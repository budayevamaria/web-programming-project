# HomeSync

A digital platform for managing and analyzing family responsibilities. It tracks physical
chores ("the doing") and mental load ("the thinking": planning, remembering, organizing,
coordinating), then shows how the work is shared.

**Team:** Budayeva Mariya (Team Lead, Backend) · Tursungali Diara (ML/AI, DevOps-QA) · Lyubeznova Nika (Frontend)

| Part | Stack | Folder |
|---|---|---|
| Frontend | React 18, Vite, React Router, lucide-react icons, plain CSS (design tokens from Figma) | `frontend/` |
| Backend | Node.js, Express, Mongoose, JWT auth, zod validation | `backend/` |
| Database | MongoDB | — |
| ML | Python, FastAPI, scikit-learn | `ml/` |
| AI | OpenAI API, OpenAI Agents SDK (optional; there is a rule-based fallback) | `backend/src/ai/`, `backend/src/services/ai.js` · docs: `docs/AI_README.md` |
| Design | Figma (UI/UX and prototype) | `HomeSync.fig` |

---

## Run

You need Node 20+, Python 3.10+ and MongoDB running on `localhost:27017`. Start each part in its own terminal:

```bash
# 1. ML service
cd ml
python -m venv .venv                 # Windows: py -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python train.py                      # prints cross-validated scores
uvicorn app:app --port 8000

# 2. API
cd backend
cp .env.example .env                 # add OPENAI_API_KEY here if you have one
npm install
npm run seed                         # optional demo data
npm run dev                          # http://localhost:5000

# 3. Frontend
cd frontend
npm install
npm run dev                          # http://localhost:5173 (proxies /api to :5000)
```

Open **http://localhost:5173**. With the demo data, log in as `nika.miller@email.com` / `homesync1`
(`anna.miller@…` and `ivan.miller@…` use the same password).


