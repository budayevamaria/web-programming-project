
import sys
import json
import joblib
import pandas as pd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "household_workload_model.joblib"

def predict_workload(data):
    model = joblib.load(MODEL_PATH)

    features = pd.DataFrame([{
        "tasks_count": data["tasks_count"],
        "avg_duration": data["avg_duration"],
        "frequency": data["frequency"],
        "day_of_week": data["day_of_week"]
    }])

    prediction = float(model.predict(features)[0])

    return {
        "predicted_weekly_minutes": round(prediction, 2),
        "predicted_weekly_hours": round(prediction / 60, 2),
        "model": "RandomForestRegressor"
    }

if __name__ == "__main__":
    try:
        input_data = json.loads(sys.stdin.read())
        result = predict_workload(input_data)
        print(json.dumps(result))
    except Exception as error:
        print(json.dumps({"error": str(error)}))
        sys.exit(1)
