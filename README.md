# Climate Plot by Null pointers

**Where should your next rupee go?** Climate Plot is an AI home energy advisor that tells Pakistani families exactly how to spend their budget to keep the house cool and cut the electricity bill.

Built for the GDG hackathon at the Institute of Space Technology (IST), Islamabad, December 2026.

| | |
|---|---|
| **Live app** | **https://climate-plot.vercel.app** (website + API). The Firebase Hosting + Cloud Run copy at https://climate-plot.web.app ran on the BuilderSpace event credits; since those ended (13 Dec) its API is offline, so use the Vercel link. |
| **Demo video** | [Download the demo video (MP4, 2:41)](https://github.com/MuhammadRumman412/Hackathon-26/raw/main/docs/demo/climate-plot-demo.mp4). GitHub can't play the 50 MB file in the page: click the link to download it, or open [docs/demo/climate-plot-demo.mp4](docs/demo/climate-plot-demo.mp4), click **Raw** and download the video. |
| **LinkedIn announcement** | https://lnkd.in/p/dJFQJzgU |
| **Documentation** | [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) |
| **Architecture** | [docs/architecture.svg](docs/architecture.svg) |
| **Google Stitch** | [design/stitch/](design/stitch/README.md) |
| **Google AI Studio** | [docs/ai-studio/](docs/ai-studio/README.md) |

**Team Null pointers:** Ibrahim Imran (team lead), Muhammad Rumman, Arham Kamran

## The problem

Pakistani families pay more for electricity every summer, and most of it goes on cooling. When they spend on the house (insulation, shading, windows, an inverter AC, rooftop solar), nobody tells them which choice pays back in their city, for their house and the way they use the AC, within their budget.

## What it does

- **Planner:** city, new build or upgrade, facing, AC habits and budget in five steps.
- **Bill reader:** a photo of the electricity bill is read by Gemini (units, rate, amount) and the plan is matched to it.
- **Best plan within budget:** every option is simulated hour by hour for a year of real weather, and Google OR-Tools picks the lowest 10-year cost. The page shows the bill before and after, payback, and what the next Rs 1 lakh would add.
- **Inverter ACs, rooftop solar (3/5/8 kW, net billing) and bedroom-only AC** are included in the choice.
- **Gemini assistant** in English or Urdu. It calls the engine as tools and every number is checked against it.
- **Google Maps plot finder:** find the plot and set the facing from its outline.
- **3D house** under the real sun for any hour of 21 June or 21 December.
- **Passive solar house designs for 5 cities** (Islamabad, Lahore, Karachi, Quetta, Multan), with a first-person **walk inside** the furnished house.
- **Saved plans and share links** in Firestore.

## Architecture

![Architecture](docs/architecture.svg)

```mermaid
flowchart LR
  B[Browser: React, Vite, three.js] -->|HTTPS| H[Firebase Hosting]
  H -->|/api/**| R[Cloud Run: FastAPI]
  R --> O[OR-Tools CP-SAT]
  R --> T[(Simulation tables<br/>Earth Engine ERA5-Land, Open-Meteo)]
  R --> G[Gemini API]
  SM[Secret Manager] --> R
  B --> M[Maps JavaScript API + Places]
  B --> F[(Firestore + Anonymous Auth)]
```

## Google tools used

| Tool | Used for |
|---|---|
| Gemini API | Chat assistant with function calling; bill photo reader (`agent/`) |
| Google AI Studio | API key and prompt prototyping ([proof](docs/ai-studio/README.md)) |
| Google Stitch | Designed the bill-reading panel and the "next Rs 1 lakh" card ([proof](design/stitch/README.md)) |
| Firebase Hosting | Serves the site, forwards `/api` to Cloud Run |
| Cloud Firestore + Firebase Auth | Saved plans, share links, chats |
| Cloud Run, Cloud Build, Secret Manager | Runs the API, builds the image, keeps the Gemini key |
| Google Maps Platform | Maps JavaScript API + Places API (New) for the plot finder |
| Google Earth Engine | ERA5-Land hourly weather for the simulation |
| Google OR-Tools | CP-SAT optimiser that picks the plan |

## Tech stack

React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, three.js / React Three Fiber · Python 3.13, FastAPI, OR-Tools, pandas, pvlib · `google-genai` · Firebase, Google Cloud · GitHub Actions CI (lint, build, pytest).

## Run it locally

Needs Node 20+ and Python 3.11+.

```sh
# API, from the repo root
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export GEMINI_API_KEY=...          # optional, for chat and the bill reader
python -m uvicorn api.main:app --port 8000
```

```sh
# Website, in a second terminal
cd frontend
npm ci
cp .env.example .env.local         # optional: VITE_GOOGLE_MAPS_API_KEY for the plot finder
npm run dev                        # http://localhost:5173, proxies /api to :8000
```

Checks: `npm run lint` and `npm run build` in `frontend/`; `pip install pytest httpx && python -m pytest -q` at the root. API docs: http://localhost:8000/docs.

Deploying to Cloud Run and Firebase Hosting: see [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md#7-setup-guide) and [contracts/BACKEND.md](contracts/BACKEND.md).

## Repo layout

| Path | What |
|---|---|
| `frontend/` | The website |
| `api/` | FastAPI app and tests |
| `agent/` | Gemini chat agent and bill reader |
| `src/` | Simulation, costs, OR-Tools engine, weather builders |
| `data/engine/` | Precomputed simulation tables |
| `contracts/` | API contract, OpenAPI file, backend notes |
| `design/stitch/` | Google Stitch designs |
| `docs/` | Documentation, architecture, AI Studio proof |

## Sprint history

69+ commits by 4 authors over 9-12 Dec 2026: https://github.com/MuhammadRumman412/Hackathon-26/commits/main. A milestone summary is in [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md#9-sprint-history).

Bills are a screening estimate from a simulation model, not a building audit. Details and limits: [contracts/BACKEND.md](contracts/BACKEND.md).
