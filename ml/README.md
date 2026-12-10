# HomeSync ML service

Python, FastAPI, scikit-learn. The backend calls it at `ML_SERVICE_URL` (default `http://localhost:8000`).
If it is not running, the app keeps working with keyword rules instead.

- **Invisible work detector** (`work_model.py`): predicts whether a household task is physical work or
  mental load (planning, remembering, organizing, coordinating), with a probability for each.
  Data: `data/work.csv` (training), `data/work_eval.csv` (held-out test). Labelling rules: `data/LABELING.md`.
- **Duration estimator** (`train.py`): suggests how long a chore takes. Data: `data/chores.csv`.
- **Weekly workload forecaster** (`workload_model.py`): predicts how many minutes of chores each family
  member will actually do next week, with a range and their share of the family's total.
  Gradient-boosted trees (`HistGradientBoostingRegressor`) on what the app already stores: minutes planned
  for the week, repeating chores, chores for everyone, overdue chores, the last 4 weeks of completed work,
  mental-load responsibilities, family size and calendar events.
  Data: `data/workload.csv`, **simulated** families (HomeSync has no long real history yet);
  `python workload_model.py --simulate` regenerates it. Scores on families it never saw:
  mean error 28 minutes per person-week (vs 55 for "they do what is planned" and 101 for "same as last week"),
  R² 0.94, and the range holds about 80 % of real weeks. Someone with nothing assigned, overdue or shared gets ~0.

```bash
curl -X POST localhost:8000/workload/predict -H "Content-Type: application/json" -d '{"members": [
  {"id": "anna", "planned_minutes": 300, "planned_tasks": 8, "recurring_minutes": 180, "shared_minutes": 30,
   "overdue_minutes": 0, "done_last_week": 270, "done_2_weeks_ago": 260, "done_avg_4_weeks": 265,
   "completion_rate": 0.9, "mental_load": 3, "family_size": 3, "events": 2}]}'
# -> {"members": [{"id": "anna", "minutes": 270, "hours": 4.5, "low": 215, "high": 325, "share": 100.0, "vsPlanned": -30}], ...}
```

```bash
cd ml
python -m venv .venv            # Windows: py -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python train.py                 # trains both models into models/ and prints the scores
uvicorn app:app --port 8000     # API docs: http://localhost:8000/docs

pip install -r requirements-dev.txt
python -m pytest -q             # tests
```

`ML_TOKEN` must match the backend's: only the backend may retrain the detector with people's answers.
See the main README for how the model learns from answers and its current scores.
