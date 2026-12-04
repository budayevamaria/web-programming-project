"""
Invisible work detector: a scikit-learn text classifier for household tasks.

Given a task in plain language ("Remember the dentist on Friday") it predicts which kind of work it is,
with a probability for each class:

    physical      the doing (cooking, cleaning, driving, caring)
    planning      deciding in advance (menus, budgets, trips)
    remembering   keeping track (dates, deadlines, supplies, reminders)
    organizing    arranging and admin (booking, forms, bills, orders)
    coordinating  working it out with other people (who does what, carpools, family meetings)

Model: TF-IDF on words (1-2 grams, plus the task's main verb as an extra token) and on character
n-grams (2-5, robust to typos and word forms) -> multinomial logistic regression.
The regularisation is tuned with cross-validated log loss, so the probabilities stay honest.
The confidence threshold below which the app asks the person is chosen from out-of-fold
predictions. Labelling rules: data/LABELING.md.
"""
from __future__ import annotations

import os
import re
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, log_loss
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import FeatureUnion, Pipeline

HERE = Path(__file__).parent
DATA = HERE / "data"
MODELS = Path(os.environ.get("ML_MODELS_DIR", HERE / "models"))
MODEL_FILE = "work.joblib"

LABELS = ["physical", "planning", "remembering", "organizing", "coordinating"]
MENTAL = LABELS[1:]
TARGET_PRECISION = 0.96  # answers above the threshold should be right at least this often (else the app asks)
FEEDBACK_WEIGHT = 2.0  # a label confirmed by a person counts twice as much as a seed example

# Words that come before the real verb: "I always have to remember ...", "we need to plan ..."
FILLERS = set(
    """i we you he she they someone somebody everyone me us my our your his her their the a an
    need needs needed to have has had got gotta must should always usually often sometimes also
    please just then and will can could would want wants try tries every each again still really
    who who's whoever mostly normally typically""".split()
)
_ws = re.compile(r"\s+")
_tokens = re.compile(r"[a-z']+")


def normalize(text: str) -> str:
    t = str(text).lower().replace("’", "'").replace("`", "'")
    t = re.sub(r"\b(don't|dont|do not)\b", "dont", t)
    t = t.replace("organis", "organiz").replace("prioritis", "prioritiz")
    t = re.sub(r"[^a-z0-9' ]+", " ", t)
    return _ws.sub(" ", t).strip()


def _base_form(word: str) -> str:
    if len(word) > 5 and word.endswith("ing"):
        return word[:-3]
    if len(word) > 4 and word.endswith(("shes", "ches", "xes", "sses")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def head_word(text: str) -> str:
    """The main verb: the first word after names, pronouns and helpers ("Nika cooks ..." -> cook)."""
    original = str(text).strip().split()
    words = _tokens.findall(normalize(text))
    # "Nika cooks dinner": a capitalised name followed by a verb ending in -s
    if len(original) > 2 and original[0][:1].isupper() and len(words) > 1 and words[1].endswith("s"):
        if words[0] not in FILLERS:
            words = words[1:]
    for w in words:
        if w not in FILLERS:
            return _base_form(w)
    return "none"


def word_text(text: str) -> str:
    return f"{normalize(text)} headverb_{head_word(text)}"


def build_pipeline(C: float = 8.0) -> Pipeline:
    return Pipeline(
        [
            (
                "features",
                FeatureUnion(
                    [
                        ("words", TfidfVectorizer(preprocessor=word_text, ngram_range=(1, 2), sublinear_tf=True)),
                        ("chars", TfidfVectorizer(preprocessor=normalize, analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)),
                    ]
                ),
            ),
            ("clf", LogisticRegression(C=C, max_iter=4000, class_weight="balanced")),
        ]
    )


def load_seed() -> pd.DataFrame:
    df = pd.read_csv(DATA / "work.csv")
    df["text"] = df["text"].astype(str).str.strip()
    bad = set(df["label"]) - set(LABELS)
    if bad:
        raise ValueError(f"Unknown labels in work.csv: {bad}")
    df["key"] = df["text"].map(normalize)
    return df.drop_duplicates("key", keep="last").reset_index(drop=True)


# How many families must give the same answer before it trains the shared model. Until then an
# answer only applies to the family that gave it (the HomeSync server handles that), so one
# family's mistake or private wording can't change predictions for everyone.
# WORK_MIN_VOTES=1 learns from every answer (handy for a single-family demo).
MIN_VOTES = max(1, int(os.environ.get("WORK_MIN_VOTES", "2")))


def merge_feedback(seed: pd.DataFrame, feedback: list[dict] | None) -> pd.DataFrame:
    """Add people's confirmed labels (with enough votes); they replace seed rows with the same text."""
    df = seed.assign(weight=1.0, source="seed")
    if not feedback:
        return df
    fb = pd.DataFrame(
        [
            {"text": str(f["text"]).strip(), "label": f["label"], "votes": int(f.get("votes") or 1)}
            for f in feedback
            if f.get("label") in LABELS and str(f.get("text", "")).strip()
        ]
    )
    if fb.empty:
        return df
    fb["key"] = fb["text"].map(normalize)
    fb = fb.sort_values("votes", kind="stable").drop_duplicates("key", keep="last")
    fb = fb[fb["votes"] >= MIN_VOTES]
    if fb.empty:
        return df
    fb = fb.drop(columns="votes").assign(weight=FEEDBACK_WEIGHT, source="feedback")
    df = df[~df["key"].isin(set(fb["key"]))]
    return pd.concat([df, fb], ignore_index=True)


def choose_threshold(probs: np.ndarray, y_true: np.ndarray, classes: list[str]) -> tuple[float, float, float]:
    """Lowest confidence at which answers are right >= TARGET_PRECISION of the time."""
    pred = np.array(classes)[probs.argmax(1)]
    conf = probs.max(1)
    for t in np.arange(0.30, 0.95, 0.025):
        mask = conf >= t
        if mask.sum() >= 10 and (pred[mask] == y_true[mask]).mean() >= TARGET_PRECISION:
            return round(float(t), 3), round(float(mask.mean()), 3), round(float((pred[mask] == y_true[mask]).mean()), 3)
    return 0.9, round(float((conf >= 0.9).mean()), 3), float("nan")


def _evaluate_holdout(model: Pipeline) -> dict:
    path = DATA / "work_eval.csv"
    if not path.exists():
        return {}
    ev = pd.read_csv(path)
    pred = model.predict(ev["text"])
    return {
        "holdout_accuracy": round(float(accuracy_score(ev["label"], pred)), 3),
        "holdout_macro_f1": round(float(f1_score(ev["label"], pred, average="macro")), 3),
        "holdout_size": int(len(ev)),
    }


def train_work(feedback: list[dict] | None = None, tune: bool = True, previous: dict | None = None, verbose: bool = True) -> dict:
    """Train (or retrain with people's labels) and save the model. Returns the bundle saved to disk."""
    started = time.time()
    df = merge_feedback(load_seed(), feedback)
    X, y, w = df["text"].to_numpy(), df["label"].to_numpy(), df["weight"].to_numpy()
    cv = StratifiedKFold(5, shuffle=True, random_state=7)

    if tune or not previous:
        best = None
        for C in (4.0, 8.0, 16.0, 32.0, 64.0, 128.0):
            probs = cross_val_predict(build_pipeline(C), X, y, cv=cv, method="predict_proba", params={"clf__sample_weight": w})
            loss = log_loss(y, probs, labels=sorted(LABELS))
            if best is None or loss < best[0]:
                best = (loss, C, probs)
        loss, C, oof = best
        classes = sorted(LABELS)  # cross_val_predict orders columns like the fitted classes_
        pred = np.array(classes)[oof.argmax(1)]
        threshold, coverage, precision = choose_threshold(oof, y, classes)
        metrics = {
            "cv_accuracy": round(float(accuracy_score(y, pred)), 3),
            "cv_macro_f1": round(float(f1_score(y, pred, average="macro")), 3),
            "cv_log_loss": round(float(loss), 3),
            "confident_share": coverage,
            "confident_accuracy": precision,
        }
    else:
        C, threshold, metrics = previous["params"]["C"], previous["threshold"], dict(previous["metrics"])

    model = build_pipeline(C)
    model.fit(X, y, clf__sample_weight=w)
    metrics.update(_evaluate_holdout(model))

    bundle = {
        "model": model,
        "labels": LABELS,
        "threshold": threshold,
        "params": {"C": C},
        "metrics": metrics,
        "examples": int(len(df)),
        "seed_examples": int((df["source"] == "seed").sum()),
        "feedback_examples": int((df["source"] == "feedback").sum()),
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "train_seconds": round(time.time() - started, 2),
    }
    MODELS.mkdir(parents=True, exist_ok=True)
    tmp = MODELS / (MODEL_FILE + ".tmp")
    joblib.dump(bundle, tmp)
    os.replace(tmp, MODELS / MODEL_FILE)
    if verbose:
        print(
            f"Invisible work detector: {bundle['examples']} examples ({bundle['feedback_examples']} from people), "
            f"C={C}, threshold={threshold}, metrics={metrics}"
        )
    return bundle


def load_bundle() -> dict:
    path = MODELS / MODEL_FILE
    if not path.exists():
        return train_work()
    return joblib.load(path)


def predict(bundle: dict, texts: list[str]) -> list[dict]:
    model = bundle["model"]
    classes = list(model.classes_)
    probs = model.predict_proba(list(texts))
    out = []
    for p in probs:
        by_label = {c: float(v) for c, v in zip(classes, p)}
        ordered = sorted(LABELS, key=lambda c: -by_label.get(c, 0.0))
        top, second = ordered[0], ordered[1]
        out.append(
            {
                "label": top,
                "confidence": round(by_label[top], 3),
                "probabilities": {c: round(by_label.get(c, 0.0), 3) for c in LABELS},
                "confident": by_label[top] >= bundle["threshold"],
                "runnerUp": second,
                "kind": "physical" if top == "physical" else "mental",
                "mentalProbability": round(1.0 - by_label.get("physical", 0.0), 3),
            }
        )
    return out


if __name__ == "__main__":
    # Import by name so the saved model refers to work_model.*, not __main__.*
    import sys

    sys.path.insert(0, str(HERE))
    import work_model

    work_model.train_work()
