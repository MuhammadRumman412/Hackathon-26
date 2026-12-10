# Backend coverage

The screening model covers Islamabad, Lahore and Karachi. Each city has 96 designs for a 12 × 10 × 3 m house, with eight facings, three window ratios, two roof/wall insulation packages and two overhang depths. The reference for new builds has the same facing, 25% glazing, no overhang and no insulation. Retrofit calculations use the supplied facing and existing window ratio, assuming an initially uninsulated, unshaded house. New-build upgrade spend is relative to a 15% glazed basic shell. Financial returns compare the selected and reference designs on the same cost basis.

The hourly thermal model uses a single zone, sensible heat, 20/26 °C setpoints and an adiabatic floor. B0 conditions the house all day, B1 from 18:00 to 08:00, B3 from 18:00 to midnight. Humidity and equipment sizing are outside the model. Annual electricity includes space conditioning, lighting and plug loads. Bills use a flat illustrative tariff. Unit rates in `src/costs.py` are prototype assumptions without supplier quotes. Compare cities using the same rates. The budget covers upgrades only.

The original v1 fixtures and paired EnergyPlus tables were unavailable. The API returns null for calibrated ranges and benchmark savings. The “medium” confidence field follows the contract for a non-benchmark design. B2 requires a bedroom model. Requests for B2, PV, AC equipment choice, other floor areas, total construction budgets or the legacy greedy/rules methods receive 422. Hourly profiles, outage metrics, Gemini chat and saved plan state are outside this release.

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
