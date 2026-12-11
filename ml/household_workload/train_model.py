
import pandas as pd
import joblib

from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer

# 1. Load household workload dataset
data = pd.read_csv("household_data.csv")

print("Dataset loaded successfully")
print(data.head())
print("\nDataset shape:", data.shape)

# 2. Select input features and target
features = [
    "tasks_count",
    "avg_duration",
    "frequency",
    "day_of_week"
]

X = data[features]
y = data["weekly_minutes"]

# 3. Split data into training and testing sets
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.25,
    random_state=42
)

# 4. Create Random Forest model
model = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("regressor", RandomForestRegressor(
        n_estimators=200,
        random_state=42,
        max_depth=5
    ))
])

# 5. Train the model
model.fit(X_train, y_train)

# 6. Evaluate model performance
predictions = model.predict(X_test)

mae = mean_absolute_error(y_test, predictions)
rmse = mean_squared_error(y_test, predictions) ** 0.5

print("\n--- MODEL EVALUATION ---")
print(f"MAE: {mae:.2f} minutes")
print(f"RMSE: {rmse:.2f} minutes")

# 7. Make a sample prediction
sample = pd.DataFrame([{
    "tasks_count": 4,
    "avg_duration": 30,
    "frequency": 5,
    "day_of_week": 1
}])

predicted_minutes = model.predict(sample)[0]

print("\n--- SAMPLE PREDICTION ---")
print(f"Predicted weekly workload: {predicted_minutes:.2f} minutes")
print(f"Predicted workload: {predicted_minutes / 60:.2f} hours")

# 8. Save trained model
joblib.dump(model, "household_workload_model.joblib")

print("\nModel saved successfully!")
