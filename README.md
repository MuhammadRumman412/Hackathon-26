# Hackathon-26

LOCK IN GANG

## Main Idea

### ClimatePlot – Where Should Your Next Rupee Go?

An **AI-powered platform that helps Pakistani families reduce electricity bills and make their homes more energy-efficient within their budget.**

**In one sentence:** We're building an AI-powered home energy advisor that tells Pakistani families exactly how to spend their money to make their homes cooler and reduce electricity costs.

### User inputs

- **City** (Islamabad, Lahore, Karachi, etc.)
- **House details** (new construction or existing house)
- **AC usage habits**
- **Available budget**

### What ClimatePlot does

ClimatePlot uses AI and optimisation algorithms to recommend the **best combination of upgrades**, such as:

- Roof insulation
- Better windows
- Inverter AC
- Rooftop solar

### Outputs

- Estimated electricity savings
- Costs
- Payback periods
- A 3D model of the house

## Hackathon context

- **Event:** GDG hackathon, Institute of Space Technology (IST), Pakistan.
- **MVP due:** Fri 11 Dec 2026 (night). **Pitch:** Sat 12 Dec 2026 (pitch only on the day).
- **Theme:** any problem-solving MVP whose core architecture is built with Google tools (e.g. a Google API).
- **Judging:** problem solving + technicality.
- **Platform:** web app.
- **Budget:** $0. Free and open-source data, APIs and tools only (team rule).
- **Team:** 4 people (backend, frontend, floater, + 1), all building with AI agents.

## Google tools used

- **Gemini API**: the chat assistant (function calling over the engine, with a number check) and the electricity-bill photo reader (`agent/`).
- **Firebase**: Hosting (https://climate-plot.web.app), Cloud Firestore for saved plans and chats, Anonymous Auth.
- **Google Cloud**: Cloud Run runs the API, Secret Manager holds the Gemini key, Cloud Build builds it.
- **Google Maps Platform**: Maps JavaScript API + Places API (New) for finding the plot and its facing.
- **Google Earth Engine**: ERA5-Land weather for the hourly simulation tables.
- **Google OR-Tools**: the CP-SAT optimiser that picks the plan.
- **Google Stitch**: designed the bill-reading progress panel and the "next Rs 1 lakh" card from our design system. Proof, prompts, exported HTML and screenshots: [`design/stitch/`](design/stitch/README.md).

## Repo

- `AGENTS.md` / `CLAUDE.md`: rules every AI agent follows (read first).
- `contracts/API_V2.md`: the API contract between the website, the API and the Gemini agent.
- `frontend/`: the website (React 18 + Vite + TypeScript + Tailwind, React Router, TanStack Query).

## Run the website

```bash
cd frontend
npm ci
npm run dev      # http://localhost:5173, proxies /api to http://localhost:8000
npm run build    # type check + production build into frontend/dist
npm run lint
```

Copy `frontend/.env.example` to `frontend/.env.local` to change `VITE_API_BASE` or the dev proxy target (`API_PROXY_TARGET`). Start FastAPI in a second terminal using the commands below. The Vite development server forwards browser requests under `/api` to FastAPI.

## Run the backend

From the repository root, use Python 3.11 or newer.
Live site: **https://climate-plot.vercel.app/** (Vercel rebuilds it automatically on every push to `main`).

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn api.main:app --port 8000
```

For the combined Vercel deployment, use the repository root (`.`) as the project's Root Directory and leave build and output overrides at their defaults. The root `vercel.json` routes `/api/**` to FastAPI and serves the React site from `frontend/`. Leave `VITE_API_BASE` unset or set it to `/api`. After deployment, visit `/api/health` on the website domain to check the connection. The chat route requires the optional agent router.

Open [interactive API docs](http://localhost:8000/docs) or start the Vite dev server above.
The API reads its annual electricity catalogue from disk and works offline.
For the backend tests, install `pytest httpx` in the same environment and run `python -m pytest -q`.
See the [backend coverage and examples](contracts/BACKEND.md).
   `ship` runs lint + build, commits only `frontend/`, pulls the latest `main` (so teammates' work isn't overwritten) and pushes. If lint or build fails, nothing is pushed.
3. The live site updates about a minute later. Progress: the Vercel check next to the latest commit at https://github.com/MuhammadRumman412/Hackathon-26/commits/main
