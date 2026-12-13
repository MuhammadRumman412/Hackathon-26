# Climate Plot: technical and product documentation

**Team:** Null pointers (Ibrahim Imran, team lead; Muhammad Rumman; Arham Kamran)
**Event:** GDG hackathon, Institute of Space Technology (IST), Islamabad, December 2026
**Live:** https://climate-plot.vercel.app (website + API). The Firebase Hosting + Cloud Run copy at https://climate-plot.web.app ran on the event credits; since they ended (13 Dec) its API is offline.
**Code:** https://github.com/MuhammadRumman412/Hackathon-26

## 1. The problem

Pakistani families pay more for electricity every summer, and most of that money goes on keeping the house cool. When a family decides to spend on the house (insulation, shading, better windows, an inverter AC, rooftop solar), nobody tells them which of these pays back in *their* city, in *their* house, for the way *they* use the AC, within *their* budget. Advice is generic, sales-led, or written for other climates. The same rupee saves very different amounts in Karachi's humid heat, Lahore's dry heat and Islamabad's cold winters.

## 2. The solution

Climate Plot is an AI home energy advisor: **where should your next rupee go?**

A family tells it their city, whether they are building new or upgrading, which way the house faces, how they use the AC, and their budget. Climate Plot then:

1. **Reads their electricity bill** from a photo (Gemini) and matches the plan to the units they actually use.
2. **Simulates every option, hour by hour, for a full year** of real weather in their city: 96 house designs × 4 AC habits × 3 cities, plus inverter ACs and 3/5/8 kW rooftop solar.
3. **Picks the best plan within the budget** with Google OR-Tools (lowest 10-year cost: upgrades plus ten years of bills), and shows the monthly bill before and after, payback, and what the next Rs 1 lakh would add.
4. **Shows the house in 3D** under the real sun for any hour of 21 June or 21 December, with the panels on the roof.
5. **Designs a passive solar house for five cities** (Islamabad, Lahore, Karachi, Quetta, Multan) from each city's sun angles and weather. Families can **walk inside it** in first person, room by room, with random Pakistani-home furniture, and see where the sun gets in.
6. **Answers questions in English or Urdu** through a Gemini assistant that calls the same engine as tools, so every number it gives is computed, not guessed.
7. **Finds the plot on Google Maps** and sets the facing from the plot outline.
8. **Saves and shares plans** (Firestore), so a family can send a plan to whoever is building the house.

## 3. Features, page by page

| Page | What it does |
|---|---|
| `/` | Picture-first landing: city tiles with savings, the 5 passive house designs, the 3D house |
| `/plan` | 5-step planner: city, house, direction (Google Maps plot finder or compass), AC use, budget; bill photo reader |
| `/results` | The plan: bill before/after, what to build and why, "next Rs 1 lakh", 3D house, city comparison, cost-vs-bill chart, change-the-design with Gemini, save and share, walk inside the city's passive house |
| `/design` | Passive solar house per city: 3D outside / inside views, sun for any hour of 21 June / 21 December, airflow, reasons that light up parts of the house, climate facts, room by room, **Enter the house** walkthrough |
| `/chat` | Gemini assistant (English / Urdu) with the engine as tools |
| `/plans`, `/s/:id` | Saved plans and shared plan links |
| `/about-the-science` | How the numbers are made, sources and limits |

## 4. How it works

![Architecture](architecture.svg)

A family's request, end to end:

```mermaid
sequenceDiagram
  participant F as Family (browser)
  participant H as Firebase Hosting
  participant R as Cloud Run (FastAPI)
  participant G as Gemini API
  participant S as Firestore
  F->>H: open climate-plot.web.app
  F->>R: POST /api/agent/read-bill (bill photo)
  R->>G: gemini-3.5-flash-lite reads units, rate, amount
  F->>R: POST /api/recommend (city, house, facing, AC use, budget, bill)
  R->>R: scale simulation tables, OR-Tools CP-SAT picks the plan
  R-->>F: plan, bills, payback, next Rs 1 lakh
  F->>R: POST /api/agent/chat (question)
  R->>G: gemini-3.8-flash with engine tools
  G-->>R: tool calls, R runs them, numbers checked
  R-->>F: answer in English or Urdu
  F->>S: save plan, share link /s/{id}
```

- **Simulation (offline, `src/generate.py`).** A single-zone hourly thermal (RC) model of a 120 m² house (12 × 10 × 3 m), with 20/26 °C setpoints, solar gains through each facade, lights and plug loads. Bedroom-only AC (B2) uses a second zone. Rooftop solar uses pvlib. Inputs: ERA5-Land hourly weather from Google Earth Engine (2023), ERA5 via Open-Meteo for the bedroom and solar tables, and TMYx typical years. Output: `data/engine/annual.csv`, `bedrooms.csv` and `solar.csv`.
- **Planner engine (`src/engine.py`, `api/main.py`).** FastAPI loads the tables at start. `/api/recommend` scales the tables to the family's bill (12-month units), prices every upgrade (`src/costs.py`), and uses **OR-Tools CP-SAT** to pick the feasible plan with the lowest 10-year cost within budget. It also returns the reference bill, payback, and the plan the next Rs 1 lakh would buy (what it adds and what it drops).
- **Gemini agent (`agent/`).**
  - `/api/agent/chat` runs Gemini (`gemini-3.8-flash`) with manual function calling over `recommend_plan`, `preview_design_change`, `compare_cities` and `compare_facings`, then checks every number in the reply against the tool results.
  - `/api/agent/read-bill` sends the bill photo to `gemini-3.5-flash-lite` with minimal thinking and gets units, rate and amount back as JSON in about 5 s.
  - Both fall back across models when one is busy.
- **Passive solar designs (`frontend/src/components/passive/`).** Each city's house is built by code: room outlines → walls → openings, and shade depths come from the sun maths (`kit.ts`, `designs.ts`, `quetta.ts`, `multan.ts`). Climate facts: `climate.ts`.
- **Walkthrough (`frontend/src/components/walkthrough/`).** A navigation graph (`nav.ts`) of standing spots, doors and open sides. Camera paths are straight legs with rounded corners (`path.ts`). Furniture is placed at random per room type and never blocks doors, windows or walking paths (`furnitureLayout.ts`).

## 5. Tech stack

| Layer | Tools |
|---|---|
| Website | React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, three.js + React Three Fiber + drei, Lenis |
| API | Python 3.13, FastAPI, Pydantic, OR-Tools CP-SAT, pandas, NumPy |
| AI | Gemini API through `google-genai` |
| Data | pvlib, Google Earth Engine (ERA5-Land), Open-Meteo (ERA5), TMYx (climate.onebuilding.org) |
| Storage | Cloud Firestore, Firebase Anonymous Auth |
| Hosting | Firebase Hosting, Cloud Run (asia-south1), Secret Manager, Cloud Build, Artifact Registry; Vercel mirror |
| Quality | GitHub Actions (website lint + build, backend pytest: 29 tests), ESLint, TypeScript strict |

## 6. Google tools used

| Google tool | Where | What for |
|---|---|---|
| **Gemini API** | `agent/router.py`, `agent/bill.py`, `agent/gemini.py` | Chat assistant with function calling; bill photo reading |
| **Google AI Studio** | [`docs/ai-studio/`](ai-studio/README.md) | API key; prototyping the bill-reader and assistant prompts |
| **Google Stitch** | [`design/stitch/`](../design/stitch/README.md) | Designed the bill-reading progress panel and the "next Rs 1 lakh" card from our design system (`design/stitch/DESIGN.md`) |
| **Firebase Hosting** | `firebase.json`, `.firebaserc` | Serves the site, forwards `/api/**` to Cloud Run |
| **Cloud Firestore + Firebase Auth** | `frontend/src/lib/firebase.ts`, `firestore.rules` | Saved plans, share links, saved chats |
| **Cloud Run** | `Dockerfile` | Runs the FastAPI service |
| **Secret Manager** | secret `gemini-api-key` | Gemini key for Cloud Run |
| **Cloud Build + Artifact Registry** | `gcloud run deploy --source .` | Builds the API image |
| **Google Maps Platform** | `frontend/src/components/PlotMap.tsx` | Maps JavaScript API + Places API (New): find the plot, set the facing |
| **Google Earth Engine** | `src/earth_engine.py` | ERA5-Land hourly weather for the simulation |
| **Google OR-Tools** | `src/engine.py` | CP-SAT optimiser that picks the plan |

## 7. Setup guide

### Run it locally

Requirements: Node 20+, Python 3.11+ (3.13 used in production).

```sh
# API (repo root)
python -m venv .venv
. .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export GEMINI_API_KEY=...       # optional: chat + bill reader; free key from https://aistudio.google.com
python -m uvicorn api.main:app --port 8000    # http://localhost:8000/docs

# Website (second terminal)
cd frontend
npm ci
cp .env.example .env.local      # optional: VITE_GOOGLE_MAPS_API_KEY for the plot finder
npm run dev                     # http://localhost:5173, proxies /api to :8000
```

Checks: `npm run lint`, `npm run build` (in `frontend/`), `python -m pytest api/tests` (with `pytest httpx`).

### Deploy to Google Cloud and Firebase

```sh
gcloud run deploy climateplot-api --source . --project <project> --region asia-south1 \
  --allow-unauthenticated --min-instances 0 --max-instances 2 --memory 1Gi \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest
(cd frontend && npm ci && VITE_GOOGLE_MAPS_API_KEY=<browser Maps key> npm run build)
firebase deploy --only hosting
```

`firebase.json` serves `frontend/dist` and forwards `/api/**` to the Cloud Run service. The Maps key is a browser key restricted by website and API (Maps JavaScript API, Places API (New)). Vercel (optional mirror): root directory `./`; `vercel.json` routes `/api/**` to FastAPI and serves `frontend/`.

More detail: [contracts/BACKEND.md](../contracts/BACKEND.md) (model, data, rebuild steps) and [contracts/API_V2.md](../contracts/API_V2.md) (API contract).

## 8. Data, assumptions and limits

- The bills are a **screening estimate** from an uncalibrated single-zone model of a standard 120 m² house, scaled to the family's bill. They are not a building audit.
- Prices of upgrades in `src/costs.py` are prototype assumptions, not supplier quotes. Solar exports use net billing at Rs 8.13/unit (NEPRA Prosumer Regulations 2026).
- Passive house designs are a starting point for an architect, not construction drawings. Quetta and Multan appear on the design page only; the planner covers Islamabad, Lahore and Karachi.
- Every number the assistant shows comes from the engine. The number check rejects replies that state numbers the tools didn't return.

## 9. Sprint history

Full history: https://github.com/MuhammadRumman412/Hackathon-26/commits/main (4 authors). Milestones:

| Date (2026) | Milestone |
|---|---|
| 9-10 Dec | Repo, problem research, idea: Climate Plot |
| 11 Dec | Website base and API contract; backend (FastAPI, OR-Tools, simulation tables, Earth Engine weather); topography background; website and API connected on Vercel |
| 12 Dec, early | Dark theme, 3D sun, picture-first landing; Gemini chat with number checking; Gemini bill reader; Firestore saved plans and share links |
| 12 Dec, day | Google Maps plot finder; bill-matched plans with inverter ACs, rooftop solar and bedroom-only AC; passive solar house per city; Cloud Run + Firebase Hosting; backend tests in CI; Google Stitch designs; tester fixes |
| 12 Dec, evening | First-person "Enter the house" walkthrough with furniture; walkthrough collision fixes; Quetta and Multan designs; documentation |
