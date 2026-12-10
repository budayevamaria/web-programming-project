"""Tests for the invisible work detector and its API.  Run:  python -m pytest -q  (from ml/)"""
import importlib
import os
import sys
from pathlib import Path

import pytest

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    # Train into a temporary folder so tests never touch the real models/
    os.environ["ML_MODELS_DIR"] = str(tmp_path_factory.mktemp("models"))
    os.environ["ML_TOKEN"] = "test-token"
    for name in ("work_model", "workload_model", "train", "app"):
        sys.modules.pop(name, None)
    app_module = importlib.import_module("app")
    from fastapi.testclient import TestClient

    return TestClient(app_module.app)


def predict(client, *texts):
    r = client.post("/work/predict", json={"texts": list(texts)})
    assert r.status_code == 200, r.text
    return r.json()["results"]


def test_probabilities_cover_all_five_kinds(client):
    (r,) = predict(client, "Plan the weekly meals")
    assert set(r["probabilities"]) == {"physical", "planning", "remembering", "organizing", "coordinating"}
    assert abs(sum(r["probabilities"].values()) - 1) < 0.01
    assert r["label"] == "planning" and r["kind"] == "mental"
    assert r["confidence"] == max(r["probabilities"].values())


@pytest.mark.parametrize(
    "text,label",
    [
        ("Cook dinner", "physical"),
        ("Plan dinner", "planning"),
        ("Water the plants", "physical"),
        ("Remember to water the plants", "remembering"),
        ("Book the dentist", "organizing"),
        ("Drive the carpool", "physical"),
        ("Coordinate the carpool", "coordinating"),
        ("Ask Anna to feed the dog", "coordinating"),
        ("Nika cooks dinner every evening", "physical"),
        ("I always have to remember the school forms", "remembering"),
    ],
)
def test_doing_vs_thinking_pairs(client, text, label):
    (r,) = predict(client, text)
    assert r["label"] == label, r


def test_vague_text_is_not_confident(client):
    (r,) = predict(client, "Christmas")
    assert r["confident"] is False


def test_holdout_quality(client):
    info = client.get("/work/info").json()
    m = info["metrics"]
    assert m["holdout_accuracy"] >= 0.85, m
    assert m["cv_accuracy"] >= 0.8, m
    assert 0.3 <= info["threshold"] <= 0.95
    assert m["confident_accuracy"] >= 0.9, m


def test_retrain_needs_the_token(client):
    r = client.post("/work/retrain", json={"examples": [{"text": "Feed the goldfish", "label": "physical"}]})
    assert r.status_code == 401
    r = client.post("/work/retrain", headers={"X-ML-Token": "wrong"}, json={"examples": []})
    assert r.status_code == 401


def test_people_labels_are_learned(client):
    text = "Sort out the Christmas stockings"
    before = predict(client, text)[0]
    target = "planning" if before["label"] != "planning" else "coordinating"
    # agreed by two families: becomes shared training data
    examples = [{"text": text, "label": target, "votes": 2}, {"text": "Sort out the Easter baskets", "label": target, "votes": 2}]
    r = client.post("/work/retrain", headers={"X-ML-Token": "test-token"}, json={"examples": examples})
    assert r.status_code == 200, r.text
    assert r.json()["feedbackExamples"] == 2
    after = predict(client, text)[0]
    assert after["label"] == target, (before, after)


def test_one_family_alone_does_not_change_the_shared_model(client):
    # one family's answer (a vague word, or relabelling a seed example) stays with that family
    r = client.post(
        "/work/retrain",
        headers={"X-ML-Token": "test-token"},
        json={"examples": [{"text": "Cook dinner", "label": "coordinating", "votes": 1}, {"text": "Christmas", "label": "planning", "votes": 1}]},
    )
    assert r.status_code == 200 and r.json()["feedbackExamples"] == 0
    assert predict(client, "Cook dinner")[0]["label"] == "physical"
    assert predict(client, "Christmas")[0]["confident"] is False


def test_people_override_seed_labels(client):
    # "Pack for the trip" is physical in the seed data; two families agreeing replace that row
    r = client.post(
        "/work/retrain",
        headers={"X-ML-Token": "test-token"},
        json={"examples": [{"text": "Pack for the trip", "label": "organizing", "votes": 2}]},
    )
    assert r.status_code == 200
    assert predict(client, "Pack for the trip")[0]["label"] == "organizing"
    # retrain with no labels: back to the seed data only
    r = client.post("/work/retrain", headers={"X-ML-Token": "test-token"}, json={"examples": []})
    assert r.json()["feedbackExamples"] == 0
    assert predict(client, "Pack for the trip")[0]["label"] == "physical"


def test_bad_input(client):
    assert client.post("/work/predict", json={"texts": []}).status_code == 422
    assert client.post("/work/predict", json={"texts": ["   "]}).status_code == 422
    assert client.post("/work/predict", json={"texts": ["x"] * 51}).status_code == 422
    bad = client.post("/work/retrain", headers={"X-ML-Token": "test-token"}, json={"examples": [{"text": "Do it", "label": "napping"}]})
    assert bad.status_code == 422


def test_responsibility_form_classify_still_works(client):
    r = client.post("/classify", json={"title": "Remember the dentist on Friday"}).json()
    assert r["category"] == "remembering"
    assert set(r["scores"]) == {"planning", "remembering", "organizing", "coordinating"}
    assert abs(sum(r["scores"].values()) - 1) < 0.01


def test_duration_estimate_still_works(client):
    r = client.post("/estimate", json={"title": "Vacuum the whole house"}).json()
    assert 15 <= r["minutes"] <= 180
