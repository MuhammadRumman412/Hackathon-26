# Backend coverage

The screening model covers Islamabad, Lahore and Karachi. Each city has 96 designs for a 12 × 10 × 3 m house, with eight facings, three window ratios, two roof/wall insulation packages and two overhang depths. The reference for new builds has the same facing, 25% glazing, no overhang and no insulation. Retrofit calculations use the supplied facing and existing window ratio, assuming an initially uninsulated, unshaded house. New-build upgrade spend is relative to a 15% glazed basic shell. Financial returns compare the selected and reference designs on the same cost basis.

The hourly thermal model uses a single zone, sensible heat, 20/26 °C setpoints and an adiabatic floor. B0 conditions the house all day, B1 from 18:00 to 08:00, B3 from 18:00 to midnight. B2 (only bedrooms at night) is a second zone: two 15 m² bedrooms (a quarter of the house's envelope and mass) cooled or heated from 22:00 to 07:00, coupled through 100 W/K of partitions to the rest of the house, which floats; its confidence is `lower`. Humidity and equipment sizing are outside the model. Annual electricity includes space conditioning, lighting and plug loads. Bills use a flat illustrative tariff. Unit rates in `src/costs.py` are prototype assumptions without supplier quotes. Compare cities using the same rates. The budget covers upgrades only; the optimiser picks the lowest ten-year cost (upgrades plus ten years of bills) within it.

Inverter ACs (`include_ac_choice`) replace the current AC's cooling COP (`cop_cool`, default 3.0) with a seasonal 4.5; heating keeps the current figure. A whole house needs three 1.5-ton units, B2 two; a retrofit pays Rs 1.75 lakh per fitted unit, a new build Rs 40,000 extra per unit over a fixed-speed one. Rooftop solar (`include_pv`) comes in 3, 5 and 8 kWp at Rs 1 lakh per kWp, on-grid without battery, south-facing at 20° with NOCT 45 °C, −0.4 %/°C, 14% system and 4% inverter losses. Self-use is the sum over the year's 8,760 hours of min(house demand, panel output) for each design, habit and AC; exports earn `buyback_pkr_per_kwh` (default Rs 8.13, net billing under the NEPRA Prosumer Regulations 2026, not open to every connection). A family's yearly units (`bill_yearly_kwh`) scale the typical house: the heating/AC part is scaled to the bill with lights and appliances kept, or the whole house when the bill is below lights and appliances; self-use is scaled down with demand, which can only under-count it.

For self-use only, the plug load's hourly shape (3 W/m², a quarter of it while the house is assumed empty, 08:00-18:00) is replaced by when Pakistani household appliances actually run, with the same daily use (5,940 Wh), so the yearly appliance units and the bills without solar stay the same and only the timing moves (`APPLIANCE_W` in `src/costs.py`; the generator asserts the daily totals match). A fridge runs at 118 W every hour (NEECA's NEEC Action Plan 2023-2030 puts a non-inverter refrigerator at 1,036 kWh a year, [PDF](https://neeca.pk/neecagov/neecafiles/NEEC-Action-Plan-2023-2030.pdf)). For B0, B1 and B2 someone is at home 08:00-18:00 using 150 W more (about one ceiling fan, about 120 W per the same plan, plus a TV, chargers and the water pump; an assumption); the rest of the day's use, 321.6 W on top of the fridge, falls in 18:00-23:00, and 23:00-08:00 is the fridge alone. For B3 (both adults at work) the fridge runs all day and the rest, 444 W on top of it, falls before work (06:00-08:00) and in the evening (18:00-23:00). The reshaped load is electricity only: the thermal model keeps its original plug-load heat, an approximation, so `annual.csv` and `bedrooms.csv` are unchanged.

The original v1 fixtures and paired EnergyPlus tables were unavailable. The API returns null for calibrated ranges and benchmark savings. The “medium” confidence field follows the contract for a non-benchmark design. Requests for other floor areas, total construction budgets or the legacy greedy/rules methods receive 422. Outage metrics are outside this release. The Gemini chat agent (`agent/`, `POST /api/agent/chat`) needs `GEMINI_API_KEY` in the server environment; without it the route returns 503.

Saved plans and chats live in Cloud Firestore (Firebase project `climate-plot-cb6ed`, asia-south1), written straight from the website (`frontend/src/lib/firebase.ts`) under Firebase Anonymous Auth. `plans/{id}` holds a snapshot (results query, city, budget, design key, monthly bill, saving) that anyone with `/s/{id}` can open and only its owner can list; `chats/{id}` holds a browser's conversation and is private to it. The rules are in `firestore.rules` and are published from the Firebase console.

## Requests

See [the generated Lahore fixture](fixtures/lahore-b1-500000.json) for a complete request and response. The [OpenAPI definition](openapi.v2.json) describes the available routes.

```sh
curl http://localhost:8000/api/health
curl -H 'Content-Type: application/json' http://localhost:8000/api/recommend \
  -d '{"station":"LHR","behaviour":"B1","budget_pkr":500000}'
curl -H 'Content-Type: application/json' http://localhost:8000/api/compare-cities \
  -d '{"behaviour":"B1","budget_pkr":500000,"floor_area":120,"area_unit":"m2"}'
```

For a revision, POST the original request to `/api/revisions/preview` with the accepted design key, requested window ratio and exactly one tolerance. For example, add `"accepted_design_key":"NE-15-50-75","requested_wwr":0.25,"max_bill_increase_pkr":1000000` to the Lahore request. A successful preview returns both designs and their annual bill difference. The caller accepts by retaining the proposed key, or cancels by retaining the previous key. A percentage tolerance on a zero baseline, a missing tolerance, or an infeasible preview returns 422. Designs have uniform window ratios across facades.

## Reproduce the simulation table

Install `pvlib==0.16.1 pandas==3.1.2 numpy==2.5.5` in a Python 3.13 environment. Download the three TMYx archives listed in `data/engine/weather.json`, extract the named EPW from each and name it `<city>_2009-2023.epw`. Run `python -m src.generate /path/to/epw-directory` from the repo root. The generator verifies all EPW hashes before using them. It records annual thermal heating and cooling in kWh, other electricity in kWh and peak hourly sensible cooling in kW. The API applies the requested cooling COP and fixed heating COP of 3 to those loads. OR-Tools CP-SAT selects a feasible catalogue entry using the requested objective, then breaks ties by spend and design key.

## Google Earth Engine weather and Google Cloud serving

The Earth Engine build reads Copernicus ERA5-Land hourly reanalysis at each city's coordinates. It uses 2 m air temperature and hourly downward shortwave radiation. The model converts kelvin to °C and hourly J/m² to mean W/m², then estimates direct and diffuse light using pvlib's Erbs model at the midpoint of the hour. Daily household schedules use Pakistan local time. Each city must have every hour of the same non-leap calendar year. Results describe that year's gridded weather (roughly 11 km), including in coastal Karachi. They are not typical-year station estimates. [Earth Engine dataset and attribution](https://developers.google.com/earth-engine/datasets/catalog/ECMWF_ERA5_LAND_HOURLY)

To rebuild, use Python 3.13, a registered Earth Engine project with the API enabled, and Application Default Credentials authorized for that project. Set `PROJECT_ID` to its ID. The command replaces the catalogue after all three cities finish. Restart the API to load it. The checked-in catalogue retains its TMYx inputs until a real Earth Engine build is published. Inspect `GET /api/meta` → `weather` to identify the source and period actually served. [Earth Engine authentication](https://developers.google.com/earth-engine/guides/auth)

```sh
python -m pip install -r src/requirements-weather.txt
gcloud auth application-default login
python -m src.generate --earth-engine-project "$PROJECT_ID" --year 2023
```

For an ERA5-Land catalogue, the attribution is “Contains modified Copernicus Climate Change Service Information [weather year].” Neither the European Commission nor ECMWF is responsible for uses of these data.

Firebase Hosting serves the website at https://climate-plot.web.app and forwards `/api/**` to Cloud Run (`climateplot-api`, Mumbai). Cloud Run runs the FastAPI service with the precomputed catalogue and Google OR-Tools; the Gemini key comes from Secret Manager (`gemini-api-key`). The request path requires no Earth Engine credentials. Both live in the event project `gdp-event-vsuzvw` (`.firebaserc`, Hosting site `climate-plot`); saved plans stay in the Firestore project above. The same app is also on Vercel (https://climate-plot.vercel.app). The Cloud Build and Artifact Registry steps used by source deployment can incur charges. [Cloud Run source deployment](https://cloud.google.com/run/docs/deploying-source-code) · [Firebase Hosting integration](https://firebase.google.com/docs/hosting/cloud-run)

```sh
gcloud run deploy climateplot-api --source . --project gdp-event-vsuzvw --region asia-south1 --allow-unauthenticated --min-instances 0 --max-instances 2 --memory 1Gi --set-secrets GEMINI_API_KEY=gemini-api-key:latest
(cd frontend && npm ci && VITE_GOOGLE_MAPS_API_KEY=<browser Maps key> npm run build)
firebase deploy --only hosting
```

## Bedroom (B2) and rooftop-solar tables

`data/engine/bedrooms.csv` (B2 rows, same columns as `annual.csv`) and `data/engine/solar.csv` (yearly panel output and self-use per station, habit, design, AC and size) come from the same 2023 ERA5 weather fetched from Open-Meteo's free archive (no login): 2 m temperature from ERA5-Land, solar radiation from ERA5, the reanalysis ERA5-Land's own radiation is interpolated from. Rebuilding B0/B1/B3 from these drivers matches the Earth Engine table within about 1% (median) on cooling. `/api/meta` reports the source per habit (`weather_by_behaviour`) and for solar (`solar.weather`). Rebuild with `python -m src.generate --open-meteo --year 2023` (needs `src/requirements-weather.txt`).
