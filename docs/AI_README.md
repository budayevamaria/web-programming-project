# HomeSync — AI Multi-Agent System

## 1. Overview

HomeSync uses a multi-agent AI architecture to analyze household responsibilities, physical workload, mental load, workload distribution, and possible improvements.

The system is built with Node.js, JavaScript, and the OpenAI Agents SDK.

The architecture consists of one main orchestrator and four specialized AI agents.

## 2. Agent Architecture

### HomeSync Manager
**Role:** Main orchestrator.

Responsibilities:
- Understand user requests.
- Select appropriate specialist agents.
- Delegate tasks to specialists.
- Pass relevant information between agents.
- Combine specialist results into one response.
- Ask clarifying questions when information is missing.

### Task Analysis Agent
**Role:** Household task analysis.

Responsibilities:
- Identify household activities.
- Distinguish physical work from mental load.
- Identify planning, remembering, organizing, and coordination.
- Detect missing information.
- Avoid inventing task ownership or responsibilities.

### Workload Calculation Agent
**Role:** Workload calculation.

Responsibilities:
- Calculate weekly workload using task frequency and duration.
- Convert minutes into hours.
- Calculate physical and mental workload separately when data is available.
- Preserve unknown values instead of inventing information.

Formula:

Weekly workload = Task frequency per week × Task duration in minutes / 60

### Fairness Analysis Agent
**Role:** Household workload balance analysis.

Responsibilities:
- Evaluate the distribution of household responsibilities.
- Consider physical workload and mental load.
- Identify possible workload imbalances.
- Distinguish time differences from overall fairness.
- Identify missing information.

### Recommendation Agent
**Role:** Workload distribution recommendations.

Responsibilities:
- Suggest practical ways to distribute household responsibilities.
- Consider physical and mental workload.
- Provide alternative distribution scenarios.
- Never change task assignments without user approval.

## 3. Agent Communication

HomeSync Manager coordinates the specialist agents through agent tools using the OpenAI Agents SDK.

Typical workflow for a fairness and redistribution request:

1. Task Analysis Agent identifies household tasks and mental load.
2. Workload Calculation Agent calculates weekly workload when sufficient data is available.
3. Fairness Analysis Agent evaluates possible workload imbalances.
4. Recommendation Agent suggests alternatives when requested.
5. HomeSync Manager combines the results and responds to the user.

Not every specialist is required for every request. The Manager selects agents according to the user's request.

## 4. Technology Stack

- JavaScript (ES Modules)
- Node.js
- OpenAI Agents SDK (`@openai/agents`)
- OpenAI API
- Express.js
- Zod
- Node.js built-in test runner

## 5. Project Structure

```text
backend/
├── src/
│   ├── ai/
│   │   ├── agents/                     (agent prompts, unchanged)
│   │   │   ├── agentConfig.mjs
│   │   │   ├── homeSyncManager.mjs
│   │   │   ├── taskAnalysisAgent.mjs
│   │   │   ├── workloadCalculationAgent.mjs
│   │   │   ├── fairnessAnalysisAgent.mjs
│   │   │   └── recommendationAgent.mjs
│   │   └── agents.js                   (feeds the agents the family's real records)
│   ├── services/ai.js                  (AI Assistant chat: agents → single model call → rules)
│   └── routes/insights.js              (POST /api/ai/chat)
└── test/
    └── agents.test.js
```

## 6. API Integration

The agents answer the **AI Assistant** chat in the app (a Premium feature):

`POST /api/ai/chat` (logged in, with a JWT bearer token)

Request:

```json
{
  "messages": [{ "role": "user", "content": "Is the work in our home shared fairly?" }]
}
```

Response:

```json
{
  "reply": "AI-generated response",
  "source": "agents",
  "agents": ["analyze_household_tasks", "analyze_workload_fairness"]
}
```

The server adds the family's saved chores and responsibilities (who, how often, how long) to the
request, so the agents work with real data. If the agents fail or time out, the chat falls back to a
single model call (`source: "openai"`), and without an API key to rule-based answers (`source: "rules"`).

## 7. Environment Configuration

Configure these variables in `backend/.env` (see `backend/.env.example`):

```env
OPENAI_API_KEY=your_secret_api_key
OPENAI_MODEL=gpt-4o-mini
# optional
OPENAI_AGENTS_MODEL=
AI_AGENTS=1                 # 0 turns the agents off
AI_AGENTS_TIMEOUT_MS=90000
```

Never commit `.env` or expose API keys in source code.

## 8. Testing

```bash
cd backend
npm test
```

`test/agents.test.js` runs the agents with a fake model, so it needs no API key.

The tests performed during development confirmed:
- Task Analysis Agent invocation.
- Workload Calculation Agent invocation.
- Fairness Analysis Agent invocation.
- Recommendation Agent invocation.
- Sequential delegation through HomeSync Manager.
- Successful HTTP request to `/api/ai`.
- Successful AI response with HTTP status 200.

## 9. Important System Rules

The AI system must:
- Never invent household tasks or facts.
- Never assume who performs or manages a task.
- Distinguish physical work from mental load.
- Preserve missing information as unknown.
- Avoid judging or blaming household members.
- Avoid treating equal working hours as automatic fairness.
- Never change household assignments without explicit approval.
- Respond in the same language as the user.

## 10. Current Development Status

Implemented:
- Five AI agents.
- Specialist delegation through HomeSync Manager.
- OpenAI API configuration.
- Express AI endpoint.
- Agent orchestration tests.
- HTTP API integration test.
- Initial Git commits on `feature/homesync-ai-agents`.

Remaining integration work:
- Connect the frontend to `POST /api/ai`.
- Add appropriate authentication and user-level access controls.
- Perform broader scenario and error-handling tests.
- Validate the complete application integration.

The AI multi-agent backend module has a working initial implementation and has passed the described development tests.