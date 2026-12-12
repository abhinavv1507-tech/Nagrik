# NAGRIK — Smart Civic Platform

NAGRIK helps people in India discover government schemes, understand eligibility, and get help with applications through a multilingual chat assistant. The platform combines a Next.js citizen portal, a FastAPI AI backend, and a Neo4j scheme knowledge graph.

## What you can do

- Ask the AI assistant questions by text, voice, or supported image/document attachments.
- Browse, search, compare, and open government scheme details.
- See scheme recommendations informed by profile details, the current chat topic, eligibility rules, and graph relationships.
- Continue a sample scholarship application flow and view application information.
- Use the portal in English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, and Kannada.

## Run locally

### Requirements

- Node.js 20 or newer and npm
- Python 3.10 or newer
- A Gemini or OpenRouter API key for AI chat
- Neo4j credentials for live scheme and graph data

### 1. Configure the backend

In PowerShell from the repository root:

```powershell
Copy-Item nagrik-agent-backend\.env.example nagrik-agent-backend\.env
```

Edit `nagrik-agent-backend/.env` and add the credentials you plan to use:

```env
LLM_PROVIDER=gemini
LLM_MODEL=gemini-3.5-flash-lite
GEMINI_API_KEY=your_gemini_api_key

NEO4J_URI=neo4j+s://your-instance.databases.neo4j.io
NEO4J_USER=your_neo4j_username
NEO4J_PASSWORD=your_neo4j_password
```

Alternatively, select OpenRouter and provide `OPENROUTER_API_KEY`. `SARVAM_API_KEY` enables Sarvam speech and translation features. `TAVILY_API_KEY` is optional for the scheme discovery crawler. Keep secrets out of source control.

### 2. Install dependencies

```powershell
cd nagrik-agent-backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt

cd ..\frontend
npm install
```

The sentence-transformers embedding model may download the first time the backend uses semantic retrieval.

### 3. Start the app

From the repository root, run:

```powershell
.\start.ps1
```

This opens separate terminals for the backend and frontend. Then visit:

- Citizen portal: [http://localhost:3000](http://localhost:3000)
- Backend health: [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)
- Interactive API docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

You can also start each service manually:

```powershell
# Terminal 1 — backend
cd nagrik-agent-backend
py -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — frontend
cd frontend
npm run dev
```

## Configuration

| Variable | Used by | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Backend | Gemini chat model when `LLM_PROVIDER=gemini` |
| `OPENROUTER_API_KEY` | Backend | OpenRouter model when `LLM_PROVIDER=openrouter` |
| `LLM_PROVIDER`, `LLM_MODEL` | Backend | Selects the chat model provider and model |
| `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` | Backend | Scheme graph and semantic retrieval database |
| `SARVAM_API_KEY` | Backend | Speech recognition, speech generation, and language services |
| `TAVILY_API_KEY` | Backend | Optional scheme discovery crawler |
| `NEXT_PUBLIC_API_URL` | Frontend | FastAPI URL used by browser-side requests; defaults to `http://127.0.0.1:8000` |
| `API_BASE_URL` | Frontend server | FastAPI URL used to render the first scheme catalogue page; defaults to `http://127.0.0.1:8000` |

For local development, the frontend can display sample schemes when the catalogue API is unavailable.

## How it works

1. The Next.js app renders the citizen portal and calls the FastAPI backend for chat and scheme data.
2. The chat API routes a conversation through a LangGraph flow, which can use retrieval and tools before returning an answer.
3. Scheme endpoints read scheme and eligibility relationships from Neo4j. Recommendations retrieve related graph candidates and rank them using chat-topic terms, known profile rules, and viewed-scheme history.
4. Voice and document handling happen at the API boundary, then feed extracted text into the conversation flow.

## Main API endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Backend status and active model configuration |
| `POST` | `/chat` | Send a text message or supported attachment |
| `POST` | `/chat/voice` | Submit audio for voice conversation |
| `GET` | `/api/schemes` | Browse and search the scheme catalogue |
| `GET` | `/api/schemes/recommendations` | Get profile- and intent-aware recommendations |
| `GET` | `/api/schemes/{scheme_id}` | Get scheme details |
| `POST` | `/api/schemes/track-view` | Record a scheme view for graph-based personalization |
| `POST` | `/applications/scholarship/continue` | Continue the sample scholarship application flow |

See `/docs` while the backend is running for request and response details.

## License

See [LICENSE](LICENSE).
