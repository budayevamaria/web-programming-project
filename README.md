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

## Run it

### Option A: Docker (easiest)

```bash
docker compose up --build
docker compose exec backend npm run seed      # optional demo family
```

Open **http://localhost:8080**. With the demo data, log in as `nika.miller@email.com` / `homesync1`
(`anna.miller@…` and `ivan.miller@…` use the same password).

To turn on OpenAI, run `OPENAI_API_KEY=sk-... docker compose up --build`.

### Option B: Run each part locally

You need Node 20+, Python 3.10+ and MongoDB running on `localhost:27017`.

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

Tests:
- `cd backend && npm test`: effort model, AI agents and fallbacks, ML fallbacks, payments, recurrence, invite codes.
- `cd ml && pip install -r requirements-dev.txt && python -m pytest -q`: invisible work detector and ML API.

---

## Screens (all built from the Figma file)

Landing · Login · Registration · Create family (onboarding) · Join family · Dashboard · Tasks ·
Create/Edit task · Task details · Task completed · Calendar (month / week / day) · Add/Edit event ·
Family · Invite member · Invitation sent · Mental load · Add/Edit responsibility · Analytics ·
AI Assistant · Task Analysis · Workload & Fairness · AI Recommendations.

Every screen is responsive. On phones the sidebar becomes a bottom navigation bar, as in the
Figma mobile frames.

## How it works

### Data model (`backend/src/models`)
- **User** has a name, email, password hash, avatar colour, family, and a role (`admin` or `member`).
- **Family** has a name, an invite code (e.g. `MILLER26`) and members.
- **Task** is a physical chore. It has an assignee, due time and duration, priority, reminder,
  repeat rule, checklist steps, and a status (`todo`, `in_progress` or `done`).
- **Responsibility** is mental-load work. It has a category (planning, remembering, organizing or
  coordinating), an owner, a deadline, a repeat rule, a description of what ownership includes,
  and an optional linked chore. The chore owner and the mental-load owner can be different
  people.
- **Event** is a calendar entry. It has a kind (chore, family moment or appointment),
  participants, location and a reminder.
- **Invitation** records an email invite. It expires after 7 days.
- **Activity** feeds the "A home in motion" list on the dashboard.

Repeating chores and responsibilities create their next occurrence automatically when they are
completed.

### Effort model (`backend/src/services/effort.js`)
- Chore points = minutes ÷ 10 × a priority weight (low 0.8, medium 1.0, high 1.25).
- Responsibility points = 4 each, × 1.5 if it repeats.
- A person's effort counts their active assignments plus the work they completed in the period.

The Analytics and Workload screens show each person's share, the completion rate, a daily trend
compared with the previous period, and a balance score (1 − Gini). A "check-in" prompt appears
when one person carries 45% or more of the effort.

### ML service (`ml/`)
- **Duration estimator:** TF-IDF (words + character n-grams) feeding Ridge regression on
  log-minutes. It suggests how long a new chore will take. The Create task form shows
  "Estimated ~45 min".
- **Invisible work detector** (`ml/work_model.py`): takes a household task in plain language and
  predicts which kind of work it is (**physical**, **planning**, **remembering**, **organizing** or
  **coordinating**), with a probability for each. It also suggests the category in the
  responsibility form ("Looks like planning"). See [Invisible work detector](#invisible-work-detector).
- Duration training data: `ml/data/chores.csv` (129 chores), typical ±1.9× error.
- If the ML service is down, the API uses keyword rules instead, so the app keeps working.

### Invisible work detector

**In the app**
- **Task analyzer** (sidebar, or *Mental load* → *Task analyzer*): write or paste a to-do list, one
  task per line. Each line is analyzed as you type and shows its kind of work, how sure the model is,
  and all five probabilities. The summary shows how much of the list is invisible work.
- **Task form:** when a new chore's title looks like mental load, the form suggests saving it as a
  responsibility instead and carries the title and category over. The responsibility form does the
  opposite ("This sounds like the doing").
- **Task labels:** every chore is labelled with its kind of work when it is created (or with the
  person's answer from the form). The label shows in the task list and on the task page, where it can
  be changed; a change is saved as training data. Renaming a task re-detects its label unless it was
  set by hand. Older tasks are labelled when the list loads, and guesses made while the ML service was
  down are replaced once it is back.
- **When it isn't sure** (below the confidence threshold), it asks "Is this the doing or the thinking
  behind it?" instead of guessing.

**Learning from answers**
- Every answer is saved as a `WorkLabel` in MongoDB. A family's own answers apply to that family's
  tasks straight away.
- Answers become training data for the shared model once **two different families** give the same
  answer. That way one family's mistake or private wording can't change predictions for everyone.
  Set `WORK_MIN_VOTES=1` on the ML service to learn from every answer (useful for a one-family demo).
- The API retrains the model in the background 5 s after answers change, and again when it starts
  (the ML service always starts from its seed data). Retraining takes about 1–2 s.

**Model** (scikit-learn)
- Features: TF-IDF on words (1–2 grams, plus the task's main verb as an extra token, so "*Cook*
  dinner" and "*Plan* dinner" differ) and on character 2–5 grams (robust to typos and word forms).
- Classifier: multinomial logistic regression. Regularisation is chosen by cross-validated log loss,
  so the probabilities stay honest.
- The confidence threshold is chosen from out-of-fold predictions as the lowest confidence where answers
  are right at least 96% of the time.
- Data: `ml/data/work.csv` (600 labelled tasks) and `ml/data/work_eval.csv` (100 differently worded
  test tasks, never used for training). Labelling rules: `ml/data/LABELING.md`.

| Current scores | |
|---|---|
| Accuracy on the 100 unseen test tasks | 97% |
| Cross-validated accuracy (5 folds) | 91% (macro F1 0.91) |
| Confidence threshold | 75%: confident on 80% of tasks, right 96% of the time on those; asks about the rest |

`python work_model.py` retrains from the CSVs and prints these scores.

### AI (`backend/src/services/ai.js`)
- **AI Assistant:** a chat grounded in the household's real data (members, chores,
  responsibilities, effort shares).
- **AI Recommendations:** three suggestions (mental load, physical work, shared routine). Each one
  has a button that opens a pre-filled Create task or Create responsibility form. Nothing is
  reassigned automatically.
- **HomeSync AI agents** (`backend/src/ai/`, OpenAI Agents SDK) answer the AI Assistant chat. The
  **HomeSync Manager** reads the question and calls the specialists it needs: **Task Analysis** (physical
  work vs. mental load, who does and who manages what), **Workload Calculation** (weekly hours from
  frequency × duration), **Fairness Analysis** and **Recommendation**. The server gives them the family's
  real records (chores with who / how often / how long, responsibilities with owner and kind). The agent
  prompts are unchanged from the `feature/homesync-ai-agents` branch. The chat shows which specialists answered.
- If the agents fail or time out (`AI_AGENTS_TIMEOUT_MS`, default 90 s), the chat falls back to a single
  model call. `AI_AGENTS=0` turns the agents off.
- Without `OPENAI_API_KEY`, both features use rule-based answers built from the same data.

## Payments: Premium with Halyk ePay

Plans follow the project presentation:

| Free | Premium (2 990 ₸ for 30 days, per family) |
|---|---|
| Basic tasks, family groups, reminders, statistics (last 7 days) | Advanced analytics (30 days, effort shares, balance score, check-in), AI recommendations and the AI assistant, report exports (CSV, print) |

- Premium belongs to the **family**: one payment unlocks it for every member. Only family **admins** can pay.
  Paying again while Premium is active adds 30 days to the current end date.
- The server enforces the plan: Premium endpoints answer `402 premium_required` for Free families.
- Flow: *Plan & billing* → **Upgrade** → Halyk payment page → back to `/app/billing/result`.
  The server never trusts the browser: it asks Halyk for the real status (`check-status`), confirms
  held payments (`AUTH` → `charge` → `CHARGE`), checks the amount, then activates Premium exactly once.
  Halyk's server notification (`postLink`) does the same, so a payment counts even if the person closes the tab.
- Price and period: `PREMIUM_PRICE_KZT`, `PREMIUM_DAYS` (2 990 ₸ is a placeholder from the halyk-pay project).

**Modes** (`HALYK_ENV` in `backend/.env`):
- `mock` (default): a built-in Halyk simulator on port 4100 with *Pay* / *Decline* buttons. No credentials, works offline.
- `test`: Halyk's real test environment, no real money. Test cards (from epayment.kz/docs/Test-credentials):
  `4405 6397 0401 5096` 01/27 CVC 321, `5522 0427 0506 6736` 01/27 CVC 775.
- `prod`: real payments with your Halyk merchant credentials.

In `test` and `prod`, Halyk can only reach the `postLink` if `PUBLIC_API_URL` is a public address
(a deployed server or a tunnel such as ngrok). On localhost the payment is still confirmed when the person
returns to the result page.

## API overview (all under `/api`)

| | |
|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET/PATCH /auth/me` | Accounts (JWT bearer token) |
| `POST /family`, `GET /family/lookup/:code`, `POST /family/join`, `GET/PATCH /family` | Families |
| `POST/DELETE /family/invitations`, `PATCH /family/members/:id` | Invitations, roles (admin only) |
| `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/:id`, `POST /tasks/:id/complete`, `PATCH /tasks/:id/subtasks/:subId`, `POST /tasks/estimate` | Chores |
| `GET/POST /responsibilities`, `GET/PATCH/DELETE /responsibilities/:id`, `POST /responsibilities/classify` | Mental load |
| `POST /work/detect`, `GET /work/info` | Invisible work detector (`{text}` or up to 50 `{texts}`) |
| `GET/POST /work/labels`, `DELETE /work/labels/:id` | People's answers (training data) |
| `GET/POST /events`, `GET/PATCH/DELETE /events/:id` | Calendar |
| `GET /dashboard`, `GET /analytics?days=7`, `GET /analysis`, `GET /search?q=` | Views |
| `POST /ai/chat`, `GET /ai/recommendations` | AI (Premium) |
| `GET /billing`, `POST /billing/checkout`, `GET /billing/payments/:id` | Plan, Halyk checkout, payment result |
| `POST /halyk/postlink?s=…` | Halyk ePay server notification |
| `GET /reports/export?days=30` | CSV report export (Premium) |

## Known gaps / next steps
- **Premium price on the landing page is fixed text** (2 990 ₸). Change it there too if you change `PREMIUM_PRICE_KZT`.
- **No refunds or automatic renewals.** Premium is bought per 30-day period; refunds are done in the Halyk merchant cabinet.
- **Emails and reminders are stored but not sent.** No email or push provider is connected.
  Invitations work through the invite code or link, or by registering with the invited email
  address. The hook for an email service is marked in `backend/src/routes/family.js`.
- **"Continue with Google"** from the login design is not implemented, because it needs OAuth
  credentials.
- **Avatars are coloured initials.** The illustrated portraits from Figma could not be
  exported.
- **Integration tests for the API routes against a real MongoDB** still need to be written.
  This is a good DevOps-QA task (e.g. supertest + mongodb-memory-server, both already in
  devDependencies).
