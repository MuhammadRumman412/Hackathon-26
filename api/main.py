from typing import Literal

from fastapi import APIRouter, FastAPI, HTTPException, Query
from pydantic import Field, model_validator

from api.models import RecommendRequest
from src import engine
from src.costs import (
    AC_UNIT_PRICE,
    AC_UNITS,
    DEFAULTS,
    INVERTER_COP,
    PV_PRICE_PER_KWP,
    PV_SIZES,
    RATES,
)

app = FastAPI(title="ClimatePlot", version="2.0")
routes = APIRouter()


def invalid(field, message):
    raise HTTPException(
        422, detail=[dict(loc=["body", field], msg=message, type="value_error")]
    )


def supported(req):
    if req.behaviour not in engine.BEHAVIOURS:
        invalid("behaviour", "Unknown AC habit")
    if req.method not in ("cpsat", "exhaustive"):
        invalid("method", "Available methods are cpsat and exhaustive")
    # Bounds keep monetary calculations finite even for extreme inputs.
    for field, value in engine.settings(req).items():
        if abs(value) > 1e6 or (field == "cop_cool" and value < 0.01):
            invalid(field, "Input outside the numerical range of the screening model")


@routes.get("/health")
def health():
    return dict(
        api_version=app.version,
        status="ok",
        tables={
            "energy_simplified": sum(map(len, engine.TABLE.values())),
            "energy_eplus": 0,
        },
    )


@routes.get("/meta")
def meta():
    return dict(
        api_version=app.version,
        stations=[
            dict(key=k, name=n, lat=a, lon=b)
            for k, (n, a, b) in engine.STATIONS.items()
        ],
        behaviours=[
            dict(key=k, name=v, name_ur=None) for k, v in engine.BEHAVIOURS.items()
        ],
        options=[
            dict(key=k, group=g, name=k, name_ur=None)
            for k, g in zip(RATES, ("envelope", "glazing", "overhang"))
        ],
        defaults={k + "_ASSUMPTION": v for k, v in DEFAULTS.items()},
        price_provenance={k: "ASSUMPTION (illustrative prototype rate)" for k in RATES},
        rates_pkr_per_m2_ASSUMPTION=RATES,
        ac_upgrade=dict(
            inverter_cop_ASSUMPTION=INVERTER_COP,
            units_by_behaviour=AC_UNITS,
            unit_price_pkr_ASSUMPTION=AC_UNIT_PRICE,
        ),
        solar=dict(
            sizes_kwp=list(PV_SIZES),
            price_pkr_per_kwp_ASSUMPTION=PV_PRICE_PER_KWP,
            yield_kwh_per_year_SIMULATED={
                s: {k: round(v) for k, v in sizes.items()} for s, sizes in engine.YIELD.items()
            },
            weather=engine.SOLAR_WEATHER,
        ),
        floor_area_m2=120,
        weather=dict(source=engine.WEATHER_SOURCE, period=engine.WEATHER_PERIOD),
        weather_by_behaviour=engine.WEATHER_BY_BEHAVIOUR,
        disclaimer=engine.NOTE,
    )


@routes.post("/recommend")
def recommend(request: RecommendRequest):
    supported(request)
    try:
        return engine.recommend(request)
    except ValueError as err:
        invalid("budget_pkr", str(err))


@routes.get("/pareto")
def pareto(
    station: Literal["ISB", "LHR", "KHI"],
    behaviour: Literal["B0", "B1", "B2", "B3"],
    mode: Literal["new_build", "retrofit"] = "new_build",
    plot_facing: Literal["N", "NE", "E", "SE", "S", "SW", "W", "NW"] | None = None,
    current_wwr: float | None = None,
    cop_cool: float | None = Query(None, gt=0),
    include_ac_choice: bool = False,
    include_pv: bool = False,
    tariff_pkr_per_kwh: float | None = Query(None, ge=0),
    buyback_pkr_per_kwh: float | None = Query(None, ge=0),
    bill_yearly_kwh: float | None = Query(None, gt=0, le=200000),
):
    if mode == "retrofit" and (plot_facing is None or current_wwr is None):
        invalid("plot_facing", "Retrofit requires facing and window ratio")
    if current_wwr is not None and current_wwr not in (0.15, 0.25, 0.4):
        invalid("current_wwr", "Supported window ratios are 0.15, 0.25 and 0.40")
    req = RecommendRequest(
        station=station,
        behaviour=behaviour,
        budget_pkr=0,
        mode=mode,
        plot_facing=plot_facing,
        current_wwr=current_wwr,
        cop_cool=cop_cool,
        include_ac_choice=include_ac_choice,
        include_pv=include_pv,
        tariff_pkr_per_kwh=tariff_pkr_per_kwh,
        buyback_pkr_per_kwh=buyback_pkr_per_kwh,
        bill_yearly_kwh=bill_yearly_kwh,
    )
    supported(req)
    cost, energy, bill = (
        "incremental_cost_pkr_ASSUMPTION",
        "annual_kwh_SIMULATED",
        "annual_bill_pkr_ASSUMPTION",
    )
    points, designs = [], []
    # The frontier is the lowest bill each amount of money buys (solar exports lower the bill
    # without lowering the units bought, so bill and units can disagree).
    for card in sorted(
        engine.cards(req), key=lambda c: (c[cost], c[bill], c["design_key"])
    ):
        point = {k: card[k] for k in ("design_key", cost, energy, bill)}
        designs.append(point)
        if not points or card[bill] < points[-1][bill]:
            points.append(point)
    return dict(api_version=app.version, points=points, designs=designs)


@routes.get("/geometry/{design_key}")
def geometry(design_key: str):
    try:
        envelope, _, _ = engine.parse_key(design_key)
    except ValueError:
        raise HTTPException(404, "Unknown design key") from None
    return dict(
        schema="climateplot.geometry/v1",
        design_key=design_key,
        units="m",
        width=12,
        depth=10,
        height=3,
        conceptual=True,
        options=engine.options(envelope),
    )


class CityRequest(RecommendRequest):
    station: None = None
    mode: Literal["new_build"] = "new_build"


@routes.post("/compare-cities")
def compare(req: CityRequest):
    plans = [
        recommend(RecommendRequest(**(req.model_dump() | {"station": s})))
        for s in engine.STATIONS
    ]
    plans.sort(
        key=lambda p: (
            p["recommended"]["annual_bill_pkr_ASSUMPTION"],
            p["recommended"]["incremental_cost_pkr_ASSUMPTION"],
            p["inputs"]["station"],
        )
    )
    return dict(
        api_version=app.version, plans=plans, ranked_by="annual_bill_pkr_ASSUMPTION"
    )


class Revision(RecommendRequest):
    accepted_design_key: str
    requested_wwr: Literal[0.15, 0.25, 0.40]
    max_bill_increase_pkr: float | None = Field(None, ge=0)
    max_bill_increase_pct: float | None = Field(None, ge=0)

    @model_validator(mode="after")
    def tolerance(self):
        if (self.max_bill_increase_pct is None) == (self.max_bill_increase_pkr is None):
            raise ValueError("Supply one annual bill tolerance in PKR or percent")
        return self


@routes.post("/revisions/preview")
def preview(req: Revision):
    supported(req)
    candidates = engine.cards(req)
    accepted = next(
        (c for c in candidates if c["design_key"] == req.accepted_design_key), None
    )
    if accepted is None or accepted["incremental_cost_pkr_ASSUMPTION"] > req.budget_pkr:
        invalid(
            "accepted_design_key",
            "Accepted design is outside the supplied plan constraints",
        )
    bill = accepted["annual_bill_pkr_ASSUMPTION"]
    if req.max_bill_increase_pct is not None and bill == 0:
        invalid("max_bill_increase_pct", "Use a PKR tolerance for a zero baseline bill")
    limit = (
        req.max_bill_increase_pkr
        if req.max_bill_increase_pct is None
        else bill * req.max_bill_increase_pct / 100
    )
    allowed = [
        c
        for c in candidates
        if c["options"]["wwr"] == req.requested_wwr
        and round(c["annual_bill_pkr_ASSUMPTION"] - bill, 2) <= limit
    ]
    candidate = engine.choose(req, allowed, req.budget_pkr)
    if candidate is None:
        invalid(
            "requested_wwr",
            "No design meets the fixed features, upgrade budget and annual bill tolerance",
        )
    delta = round(candidate["annual_bill_pkr_ASSUMPTION"] - bill, 2)
    return dict(
        accepted=accepted,
        proposed=candidate,
        bill_delta_pkr_ASSUMPTION=delta,
        bill_delta_pct_ASSUMPTION=round(100 * delta / bill, 2) if bill else None,
    )


try:
    from agent.router import router as agent_router
except ModuleNotFoundError as exc:
    if exc.name not in {"agent", "agent.router"}:
        raise
else:
    routes.include_router(agent_router, prefix="/agent")

app.include_router(routes, prefix="/api")
app.include_router(routes, include_in_schema=False)
