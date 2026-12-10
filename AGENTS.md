# ClimatePlot: rules for every AI agent

ClimatePlot is a web app that tells a Pakistani family which mix of home upgrades (roof and wall insulation, better windows, shading, window size, orientation, inverter AC, rooftop solar) gives the biggest electricity saving for their budget. Built for GDG BuilderSpace 2026. Submission: **Fri 11 Dec 2026, 11:30 PKT** (deployed link + repo + demo video).

## Non-negotiable rules

- Never invent numbers. Every energy figure, price, saving or payback shown to a user comes from the simulation tables or the cost assumptions, through the API.
- Label energy figures **SIMULATED** and prices **ASSUMPTION**. EnergyPlus results are a **BENCHMARK**, not validation against real bills.
- Show ranges, never guaranteed savings. Never write "you will save"; write "simulated saving for a reference house".
- No structural advice or claims.
- Satellite land-surface temperature is not air or indoor temperature.
- API contract: [`contracts/API_V2.md`](contracts/API_V2.md). Only add fields; never rename or remove them.

## Layout

| Folder | What lives there |
|---|---|
| `frontend/` | React + Vite + TypeScript website (Firebase Hosting) |
| `api/`, `src/`, `data/engine/` | FastAPI service, optimiser (OR-Tools CP-SAT), simulation tables (Cloud Run) |
| `agent/` | Gemini agent (google-genai), mounted by the API at `/api/agent` |
| `infra/` | Cloud Build, Firebase and BigQuery setup |
| `contracts/` | The API contract shared by everyone |

## Google stack

Firebase Hosting + Auth + Firestore; Cloud Run (FastAPI + CP-SAT); Gemini API (key in Secret Manager); Cloud Build → Artifact Registry → Cloud Run; Cloud Logging → BigQuery → Looker Studio; Earth Engine (context only).

## Checks before pushing

- Website: `cd frontend && npm ci && npm run build` (runs the type check) and `npm run lint`.
