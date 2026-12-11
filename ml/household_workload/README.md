# HomeSync Machine Learning Module

## Overview

The HomeSync ML module predicts weekly household workload using a Random Forest Regression model.

## Technologies

- Python
- Pandas
- Scikit-learn
- Joblib

## Dataset

The model uses a demonstration synthetic dataset containing household task information:

- Number of tasks
- Average task duration
- Weekly frequency
- Day of the week
- Weekly workload in minutes

## Model

RandomForestRegressor is trained to estimate weekly workload in minutes.

## Training

Run:

```bash
python train_model.py
```

The trained model is saved as `household_workload_model.joblib`.

## Prediction

Run:

```bash
python predict.py
```

The prediction script accepts JSON input through standard input.

## Backend Integration

The Node.js backend exposes:

`POST /api/ml/predict`

It invokes the Python prediction script and returns the estimated workload.

## Evaluation

The demonstration model was evaluated using:

- MAE: 32.26 minutes
- RMSE: 35.52 minutes

**Note:** The model was trained on synthetic demonstration data. These metrics do not establish accuracy on real household data.