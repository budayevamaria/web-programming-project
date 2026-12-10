"""Tests for the weekly workload forecaster and its API.  Run:  python -m pytest -q  (from ml/)"""
import importlib
import os
import sys
from pathlib import Path

import pytest

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

# A typical adult: about 5 hours planned, usually finishes most of it
ADULT = {
    "planned_minutes": 300, "planned_tasks": 8, "recurring_minutes": 180, "shared_minutes": 30,
    "overdue_minutes": 0, "done_last_week": 270, "done_2_weeks_ago": 260, "done_avg_4_weeks": 265,
    "completion_rate": 0.9, "mental_load": 3, "family_size": 3, "events": 2,
}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    # Train into a temporary folder so tests never touch the real models/
    os.environ["ML_MODELS_DIR"] = str(tmp_path_factory.mktemp("models"))
    for name in ("work_model", "workload_model", "train", "app"):
        sys.modules.pop(name, None)
    app_module = importlib.import_module("app")
    from fastapi.testclient import TestClient

    return TestClient(app_module.app)


def forecast(client, *members):
    r = client.post("/workload/predict", json={"members": list(members)})
    assert r.status_code == 200, r.text
    return r.json()


def test_one_forecast_per_member_with_a_range(client):
    out = forecast(client, {**ADULT, "id": "a"}, {**ADULT, "id": "b", "planned_minutes": 120})
    assert [m["id"] for m in out["members"]] == ["a", "b"]
    for m in out["members"]:
        assert m["low"] <= m["minutes"] <= m["high"]
        assert m["minutes"] % 5 == 0
        assert m["hours"] == round(m["minutes"] / 60, 1)
    assert out["familyMinutes"] == sum(m["minutes"] for m in out["members"])
    assert sum(m["share"] for m in out["members"]) == pytest.approx(100, abs=0.2)


def test_typical_week_is_close_to_the_plan(client):
    (m,) = forecast(client, ADULT)["members"]
    assert 200 <= m["minutes"] <= 340


def test_more_planned_work_means_more_done(client):
    light, heavy = forecast(client, {**ADULT, "planned_minutes": 150}, {**ADULT, "planned_minutes": 450})["members"]
    assert heavy["minutes"] > light["minutes"] + 100


def test_unreliable_history_lowers_the_forecast(client):
    reliable, unreliable = forecast(
        client,
        ADULT,
        {**ADULT, "completion_rate": 0.45, "done_last_week": 130, "done_2_weeks_ago": 140, "done_avg_4_weeks": 135},
    )["members"]
    assert unreliable["minutes"] < reliable["minutes"] - 40
    assert unreliable["vsPlanned"] < 0  # some planned chores will probably slip


def test_nothing_planned_and_no_history_is_near_zero(client):
    # Nothing assigned, overdue or shared: there is nothing to complete
    idle = {k: 0 for k in ADULT} | {"completion_rate": 1.0, "family_size": 4, "events": 2}
    (m,) = forecast(client, idle)["members"]
    assert m["minutes"] <= 10
    assert m["vsPlanned"] <= 10


def test_overdue_chores_count_even_with_nothing_new(client):
    idle = {k: 0 for k in ADULT} | {"completion_rate": 1.0, "family_size": 4}
    nothing, behind = forecast(client, idle, {**idle, "overdue_minutes": 240, "completion_rate": 0.6})["members"]
    assert behind["minutes"] > nothing["minutes"]


def test_range_is_ordered_and_never_a_single_point(client):
    # Real inputs where the two range models used to cross (low above high)
    diara = {"planned_minutes": 70, "planned_tasks": 2, "recurring_minutes": 0, "shared_minutes": 0, "overdue_minutes": 0,
             "done_last_week": 105, "done_2_weeks_ago": 205, "done_avg_4_weeks": 93, "completion_rate": 1,
             "mental_load": 7, "family_size": 4, "events": 2}
    (m,) = forecast(client, diara)["members"]
    assert m["low"] < m["minutes"] < m["high"]


def test_beats_simple_guesses(client):
    info = client.get("/workload/info").json()
    metrics = info["metrics"]
    assert metrics["cv_mae_minutes"] < 0.8 * metrics["baseline_planned_mae_minutes"]
    assert metrics["cv_mae_minutes"] < 0.6 * metrics["baseline_last_week_mae_minutes"]
    assert 0.72 <= metrics["range_coverage"] <= 0.9
    assert info["features"][0] == "planned_minutes"


def test_bad_input(client):
    assert client.post("/workload/predict", json={"members": []}).status_code == 422
    assert client.post("/workload/predict", json={"members": [{**ADULT, "planned_minutes": -5}]}).status_code == 422
    assert client.post("/workload/predict", json={"members": [{**ADULT, "family_size": 0}]}).status_code == 422
    # missing fields fall back to defaults (nothing planned, no history)
    assert client.post("/workload/predict", json={"members": [{"id": "new"}]}).status_code == 200
