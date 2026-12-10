"""
Train the HomeSync ML models.

1. Duration estimator  — TF-IDF (word + char n-grams) + Ridge regression on log(minutes).
   Suggests how long a chore takes from its title, so new chores get a sensible
   time slot and a fair effort score.
2. Mental-load classifier — TF-IDF + Logistic Regression.
   Suggests whether a responsibility is planning, remembering, organizing or coordinating.
3. Weekly workload forecaster — gradient-boosted trees (workload_model.py).
   Predicts how many minutes of chores each family member will do next week, with a range.

Usage:  python train.py          (writes models/*.joblib and prints cross-validated scores)
"""
from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge
from sklearn.model_selection import cross_val_score, KFold

import work_model
import workload_model
from sklearn.pipeline import FeatureUnion, Pipeline

HERE = Path(__file__).parent
DATA = HERE / "data"
MODELS = work_model.MODELS


def text_features() -> FeatureUnion:
    return FeatureUnion(
        [
            ("words", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)),
            ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1)),
        ]
    )


def duration_model() -> Pipeline:
    return Pipeline([("features", text_features()), ("ridge", Ridge(alpha=0.6))])


def train(verbose: bool = True) -> dict:
    MODELS.mkdir(exist_ok=True)
    chores = pd.read_csv(DATA / "chores.csv")

    # ---- Duration (regression on log-minutes: errors are relative, not absolute) ----
    X, y = chores["title"].str.lower(), np.log(chores["minutes"].astype(float))
    reg = duration_model()
    mae = -cross_val_score(
        reg, X, y, cv=KFold(5, shuffle=True, random_state=7), scoring="neg_mean_absolute_error"
    ).mean()
    reg.fit(X, y)
    joblib.dump(reg, MODELS / "duration.joblib")

    # ---- Invisible work detector (seed data; the HomeSync server re-sends people's labels on start) ----
    work = work_model.train_work(verbose=verbose)

    # ---- Weekly workload forecaster (minutes each person will do next week) ----
    workload = workload_model.train_workload(verbose=verbose)

    scores = {
        "duration_mae_log": round(float(mae), 3),
        # exp(MAE on log scale) = typical multiplicative error, e.g. 1.35 → ±35 %
        "duration_typical_error_factor": round(float(np.exp(mae)), 2),
        "work_cv_accuracy": work["metrics"]["cv_accuracy"],
        "work_holdout_accuracy": work["metrics"].get("holdout_accuracy"),
        "n_chores": int(len(chores)),
        "n_work_examples": work["examples"],
        "workload_cv_mae_minutes": workload["metrics"]["cv_mae_minutes"],
        "workload_range_coverage": workload["metrics"]["range_coverage"],
    }
    if verbose:
        print("Trained HomeSync models:", scores)
    return scores


if __name__ == "__main__":
    train()
