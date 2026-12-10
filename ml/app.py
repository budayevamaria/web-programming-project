"""
HomeSync ML service (FastAPI + scikit-learn).

  POST /work/predict  {"texts": ["Plan the meals", ...]}  -> kind of work + probability per class
  GET  /work/info                                         -> model size, scores, confidence threshold
  POST /work/retrain  {"examples": [{"text", "label"}]}   -> retrain with labels people confirmed
                      (header X-ML-Token must match ML_TOKEN)
  POST /estimate      {"title": "..."}                    -> {"minutes": 45}
  POST /classify      {"title": "..."}                    -> mental-load category (for the responsibility form)
  POST /workload/predict {"members": [{...}]}             -> minutes each person will do next week, with a range
  GET  /workload/info                                     -> forecaster scores and inputs
  GET  /health

Run:  uvicorn app:app --port 8000
Models are trained automatically on first start if models/*.joblib is missing.
"""
from __future__ import annotations

import hmac
import math
import os
import threading
from typing import Literal

import joblib
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

import work_model
import workload_model
from train import MODELS, train

if not all((MODELS / f).exists() for f in ("duration.joblib", work_model.MODEL_FILE, workload_model.MODEL_FILE)):
    train()

duration_model = joblib.load(MODELS / "duration.joblib")
work_bundle = work_model.load_bundle()
workload_bundle = workload_model.load_bundle()
_retrain_lock = threading.Lock()
ML_TOKEN = os.environ.get("ML_TOKEN", "homesync-dev-ml-token")

app = FastAPI(title="HomeSync ML", version="2.0.0")

Label = Literal["physical", "planning", "remembering", "organizing", "coordinating"]


class TextIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = Field(default="", max_length=2000)


class TextsIn(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=50)


class Example(BaseModel):
    text: str = Field(..., min_length=2, max_length=200)
    label: Label
    votes: int = Field(default=1, ge=1, le=100000)  # how many families gave this answer


class RetrainIn(BaseModel):
    examples: list[Example] = Field(default_factory=list, max_length=20000)


def Minutes():
    return Field(default=0, ge=0, le=10080)  # a week has 10080 minutes


class MemberWeek(BaseModel):
    """One family member and the coming week (see workload_model.py for what each field means)."""
    id: str | None = Field(default=None, max_length=64)
    planned_minutes: float = Minutes()
    planned_tasks: int = Field(default=0, ge=0, le=1000)
    recurring_minutes: float = Minutes()
    shared_minutes: float = Minutes()
    overdue_minutes: float = Minutes()
    done_last_week: float = Minutes()
    done_2_weeks_ago: float = Minutes()
    done_avg_4_weeks: float = Minutes()
    completion_rate: float = Field(default=1.0, ge=0, le=5)
    mental_load: int = Field(default=0, ge=0, le=500)
    family_size: int = Field(default=2, ge=1, le=20)
    events: int = Field(default=0, ge=0, le=500)


class WorkloadIn(BaseModel):
    members: list[MemberWeek] = Field(..., min_length=1, max_length=20)


def _info(bundle: dict) -> dict:
    return {
        "labels": bundle["labels"],
        "threshold": bundle["threshold"],
        "metrics": bundle["metrics"],
        "examples": bundle["examples"],
        "seedExamples": bundle["seed_examples"],
        "feedbackExamples": bundle["feedback_examples"],
        "trainedAt": bundle["trained_at"],
    }


def _round_minutes(m: float) -> int:
    """Snap to friendly values: 5-minute steps up to an hour, 15-minute steps after."""
    m = max(5.0, min(m, 480.0))
    step = 5 if m <= 60 else 15
    return int(step * round(m / step))


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/work/predict")
def work_predict(body: TextsIn):
    texts = [t.strip()[:200] for t in body.texts]
    if any(not t for t in texts):
        raise HTTPException(422, "Every text must contain something")
    bundle = work_bundle  # one consistent model for the whole request
    return {"results": work_model.predict(bundle, texts), "model": _info(bundle)}


@app.get("/work/info")
def work_info():
    return _info(work_bundle)


@app.post("/work/retrain")
def work_retrain(body: RetrainIn, x_ml_token: str | None = Header(default=None)):
    if not x_ml_token or not hmac.compare_digest(x_ml_token, ML_TOKEN):
        raise HTTPException(401, "Wrong or missing X-ML-Token")
    global work_bundle
    if not _retrain_lock.acquire(blocking=False):
        raise HTTPException(409, "A retrain is already running")
    try:
        bundle = work_model.train_work(
            feedback=[e.model_dump() for e in body.examples], tune=False, previous=work_bundle, verbose=False
        )
        work_bundle = bundle
        return _info(bundle)
    finally:
        _retrain_lock.release()


@app.post("/estimate")
def estimate(body: TextIn):
    # The model is trained on titles; the title carries most of the signal.
    log_minutes = float(duration_model.predict([body.title.lower()])[0])
    return {"minutes": _round_minutes(math.exp(log_minutes))}


def _workload_info(bundle: dict) -> dict:
    return {
        "features": bundle["features"],
        "metrics": bundle["metrics"],
        "rows": bundle["rows"],
        "families": bundle["families"],
        "trainedAt": bundle["trained_at"],
    }


@app.post("/workload/predict")
def workload_predict(body: WorkloadIn):
    """Minutes of chores each person will probably do next week, a range that holds ~80 % of real weeks and their share."""
    results = workload_model.predict(workload_bundle, [m.model_dump() for m in body.members])
    return {
        "members": results,
        "familyMinutes": sum(r["minutes"] for r in results),
        "model": _workload_info(workload_bundle),
    }


@app.get("/workload/info")
def workload_info():
    return _workload_info(workload_bundle)


@app.post("/classify")
def classify(body: TextIn):
    """Kind of mental load for the responsibility form, from the same detector (physical left out)."""
    text = f"{body.title} {body.description or ''}".strip()
    r = work_model.predict(work_bundle, [text])[0]
    mental = {c: r["probabilities"][c] for c in work_model.MENTAL}
    total = sum(mental.values()) or 1.0
    scores = {c: round(p / total, 3) for c, p in mental.items()}
    best = max(scores, key=scores.get)
    return {"category": best, "confidence": scores[best], "scores": scores, "physical": r["probabilities"]["physical"]}
