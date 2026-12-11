# ClimatePlot API v2 contract

The website (`frontend/`), the Gemini agent (`agent/`) and the API (`api/`) all build against this file.
Rules: **only add fields, never rename or remove them.** A feature that isn't built yet returns `null`.
Every number comes from the simulation tables or the cost assumptions; nothing is typed in by hand.

## Conventions

- **Base path.** Every route is served under `/api` (for example `GET /api/meta`). Firebase Hosting forwards `/api/**` to the Cloud Run service `climateplot-api` (asia-south1) with the path unchanged, and the Vite dev server proxies `/api` to the local API the same way, so the backend handles one path shape everywhere.
- **Labels in field names.** `_SIMULATED` = output of the energy model. `_ASSUMPTION` = depends on an assumed price or rate. `_BENCHMARK` = EnergyPlus benchmark value. The website shows the matching badge next to every such number.
- **Money** is in PKR, energy in kWh per year, percentages are 0-100 with 1 decimal.
- **Errors** use FastAPI's default shape: `422` with `{"detail": [...]}` for bad input.

## Fixed vocabulary

The website and the agent use these keys directly. `/meta` returns the display names.

| Field | Keys |
|---|---|
| `station` | `ISB` Islamabad, `LHR` Lahore, `KHI` Karachi |
| `behaviour` | `B0` AC/heater on all day, whole house · `B1` evenings and nights, whole house · `B2` only bedrooms at night · `B3` both working, AC after 6 pm |
| `mode` | `new_build`, `retrofit` |
| `plot_facing` | `N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`, or `null` (= let the optimiser choose; new build only) |
| `current_wwr` | retrofit window size: small `0.15`, medium `0.25`, large `0.40` |
| `confidence` | `high`, `medium`, `lower` (`lower` whenever behaviour is `B2`) |

## `GET /api/meta`

```json
{
  "api_version": "2.0",
  "stations": [{ "key": "LHR", "name": "Lahore", "lat": 0.0, "lon": 0.0 }],
  "behaviours": [{ "key": "B2", "name": "Only bedrooms at night", "name_ur": "string|null" }],
  "options": [{ "key": "roof_xps_50", "group": "roof", "name": "string", "name_ur": "string|null" }],
  "defaults": {
    "tariff_pkr_per_kwh_ASSUMPTION": 0.0,
    "buyback_pkr_per_kwh_ASSUMPTION": 0.0,
    "cop_cool_ASSUMPTION": 0.0,
    "tariff_escalation_pct_ASSUMPTION": 0.0,
    "discount_rate_pct_ASSUMPTION": 0.0
  },
  "price_provenance": { "roof_xps_50": "ASSUMPTION | QUOTED (date, source)" },
  "disclaimer": "string"
}
```

The `0.0` values above only show the type. Real values come from `src/costs.py`.

## `POST /api/recommend`

Request (only `station`, `behaviour` and `budget_pkr` are required; leave out a field to use the server default):

```json
{
  "station": "LHR",
  "behaviour": "B2",
  "budget_pkr": 500000,
  "mode": "new_build",
  "plot_facing": null,
  "current_wwr": null,
  "include_ac_choice": false,
  "include_pv": false,
  "tariff_pkr_per_kwh": null,
  "buyback_pkr_per_kwh": null,
  "cop_cool": null,
  "tariff_escalation_pct": null,
  "discount_rate_pct": null,
  "method": "cpsat",
  "objective": "annual_net_cost"
}
```

- `mode: "retrofit"` requires `plot_facing` and `current_wwr`.
- `method`: `cpsat` (default), `exhaustive`, `greedy`, `rules`. `objective`: `annual_net_cost` (default), `grid_kwh`.

Response:

```json
{
  "api_version": "2.0",
  "inputs": { "...": "the request, with server defaults filled in" },
  "recommended": "DesignCard",
  "alternatives": ["DesignCard"],
  "reference": { "design_key": "string", "annual_kwh_SIMULATED": 0.0 },
  "conventional_rules_result": "DesignCard | null",
  "next_100k": { "adds": ["option name"], "extra_saving_pct_SIMULATED": 0.0, "extra_cost_pkr_ASSUMPTION": 0.0 },
  "disclaimer": "string"
}
```

`next_100k` is `null` when nothing better fits within budget + Rs 100,000.

### DesignCard

```json
{
  "design_key": "string",
  "mode": "new_build",
  "options": { "orientation": "S", "wwr": 0.25, "overhang": "string", "wall": "string", "roof": "string", "glazing": "string" },
  "option_names": ["human-readable option name"],
  "annual_kwh_SIMULATED": 0.0,
  "saving_pct_SIMULATED": 0.0,
  "saving_range_pct_SIMULATED": { "p10": 0.0, "p50": 0.0, "p90": 0.0 },
  "confidence": "medium",
  "saving_pct_eplus_BENCHMARK": null,
  "incremental_cost_pkr_ASSUMPTION": 0.0,
  "spend_breakdown": [{ "item": "option name", "cost_pkr_ASSUMPTION": 0.0 }],
  "payback_years_ASSUMPTION": null,
  "npv_10y_pkr_ASSUMPTION": null,
  "peak_cooling_kw_SIMULATED": null,
  "suggested_ac_tons_SIMULATED": null,
  "heat_resilience": null,
  "ac": null,
  "pv": null
}
```

- `saving_*` is measured against `reference` (the typical house for this station, behaviour and orientation).
- `payback_years_ASSUMPTION` is `null` when the annual saving is 0 or less.
- `spend_breakdown` items sum to `incremental_cost_pkr_ASSUMPTION` within Rs 1.
- `heat_resilience` (when built): `{ "window": [14, 18], "hours_above_35c_SIMULATED": 0, "reference_hours_above_35c_SIMULATED": 0, "note": "string" }`.
- `ac` (when built): `{ "choice": "keep_existing | inverter_upgrade", "cop_ASSUMPTION": 0.0, "cost_pkr_ASSUMPTION": 0.0 }`.
- `pv` (when built): `{ "kwp": 0, "cost_pkr_ASSUMPTION": 0.0, "self_use_kwh_SIMULATED": 0.0, "export_kwh_SIMULATED": 0.0, "note": "string" }`.

## `GET /api/pareto?station=LHR&behaviour=B2&mode=new_build`

```json
{ "api_version": "2.0", "points": [{ "design_key": "string", "incremental_cost_pkr_ASSUMPTION": 0.0, "annual_kwh_SIMULATED": 0.0 }] }
```

## `GET /api/geometry/{design_key}`

Returns a `climateplot.geometry/v1` document for the 3D model. Schema to be added here with the 3D viewer.

## `POST /api/agent/chat`

Request:

```json
{
  "session_id": "string|null",
  "message": "string",
  "locale": "en | ur",
  "history": [{ "role": "user | assistant", "text": "string" }],
  "plan": { "inputs": "recommend request", "design_key": "string" }
}
```

`history` and `plan` are optional. The server keeps no memory between turns (it runs as serverless functions), so the website sends the conversation so far and the `plan` it got back from the previous reply.

Response:

```json
{
  "session_id": "string",
  "reply": "string",
  "tool_calls": [{ "name": "recommend_plan", "args": {} }],
  "recommendation": "recommend response | null",
  "design_change": {
    "before": "DesignCard",
    "after": "DesignCard",
    "bill_delta_pkr_ASSUMPTION": 0.0,
    "cost_delta_pkr_ASSUMPTION": 0.0,
    "within_budget": true
  },
  "plan": { "inputs": "recommend request", "design_key": "string" },
  "needs": ["station | behaviour | budget_pkr | plot_facing | current_wwr"],
  "grounding_ok": true,
  "numbers_checked": 0,
  "model": "gemini-3.8-flash"
}
```

- Gemini (model from `GEMINI_MODEL`, default `gemini-3.8-flash`) calls these tools, all backed by the same engine as `/recommend`: `recommend_plan`, `preview_design_change` (change facing, window size, insulation or overhang of the current design), `compare_cities`, `compare_facings`, and `ask_user` (fills `needs`).
- `design_change` is `null` unless the user changed part of the design this turn. `plan` is `null` until a plan exists.
- `grounding_ok`: every number in `reply` matches a tool result or the conversation (lakh/crore words understood, 1.5% rounding allowed, counts below 13 exempt). On a mismatch the model rewrites once; if it still fails, `grounding_ok` is `false`. `numbers_checked` counts the numbers in `reply`.
- If a Gemini call fails (overloaded, rate limit), the whole turn reruns on the next free model (`gemini-3.6-flash`, then `gemini-2.5-flash`); `model` names the one that answered.
- Errors: `503` with a string `detail` when the server has no `GEMINI_API_KEY` or every model hit its rate limit; `502` (detail includes Gemini's status) when no model answered.

## `POST /api/agent/read-bill`

Gemini reads a photo of a Pakistani electricity bill. Request: `{ "image_base64": "string", "mime_type": "image/jpeg | image/png | image/webp" }` (decoded photo up to 4 MB; the website sends a JPEG no larger than 2000 px on the long side).

Response:

```json
{
  "is_electricity_bill": true,
  "company": "LESCO",
  "bill_month": "2026-11",
  "units_kwh": 412,
  "amount_due_pkr": 28450,
  "rate_pkr_per_kwh": 69.1,
  "rate_plausible": true,
  "history": [{ "month": "2026-10", "units_kwh": 548, "bill_pkr": 39210 }],
  "yearly_units_kwh": 6224,
  "problem": null,
  "model": "gemini-3.8-flash"
}
```

- Gemini only copies printed values (structured output); the server drops impossible ones and works out `rate_pkr_per_kwh` = amount payable ÷ units (taxes included) and `yearly_units_kwh` (sum of a full 12-month history, else `null`). `rate_plausible` is `false` outside Rs 15-150 per unit.
- The website shows the numbers for the family to correct before it uses the rate as `tariff_pkr_per_kwh`. The photo isn't stored.
- Errors: `422` bad base64, `413` photo over 4 MB, `502` unreadable answer or no model answered, `503` no key or rate limit (same fallback as the chat).

## `GET /api/health`

`{ "status": "ok", "api_version": "2.0", "tables": { "energy_simplified": 0 } }` (table row counts).
