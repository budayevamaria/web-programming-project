# HomeSync ML service

Python, FastAPI, scikit-learn. The backend calls it at `ML_SERVICE_URL` (default `http://localhost:8000`).
If it is not running, the app keeps working with keyword rules instead.

- **Invisible work detector** (`work_model.py`): predicts whether a household task is physical work or
  mental load (planning, remembering, organizing, coordinating), with a probability for each.
  Data: `data/work.csv` (training), `data/work_eval.csv` (held-out test). Labelling rules: `data/LABELING.md`.
- **Duration estimator** (`train.py`): suggests how long a chore takes. Data: `data/chores.csv`.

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
