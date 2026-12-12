"""Gemini tools. Each one calls the same engine as the website; nothing here makes up a number."""

from fastapi import HTTPException
from pydantic import ValidationError

from api.models import RecommendRequest
from src import engine

FACINGS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
WINDOWS = {"small": 0.15, "medium": 0.25, "large": 0.40}
NEEDS = ["station", "behaviour", "budget_pkr", "plot_facing", "current_wwr"]
CITY = {k: name for k, (name, _, _) in engine.STATIONS.items()}

_PLAN_PARAMS = {
    "station": {"type": "string", "enum": list(engine.STATIONS), "description": "ISB Islamabad, LHR Lahore, KHI Karachi"},
    "behaviour": {
        "type": "string",
        "enum": ["B0", "B1", "B2", "B3"],
        "description": "B0 AC all day, whole house; B1 evenings and nights 6 pm-8 am, whole house; "
        "B2 only bedrooms at night (10 pm-7 am, two bedrooms); B3 both working, AC 6 pm-midnight",
    },
    "budget_pkr": {"type": "number", "description": "Upgrade budget in PKR (1 lakh = 100000)"},
    "mode": {"type": "string", "enum": ["new_build", "retrofit"], "description": "Default new_build"},
    "plot_facing": {"type": "string", "enum": FACINGS, "description": "Direction the house front faces. Leave out to let the optimiser choose (new build only)"},
    "current_wwr": {"type": "number", "enum": [0.15, 0.25, 0.4], "description": "Retrofit only: current window size small 0.15, medium 0.25, large 0.40"},
    "tariff_pkr_per_kwh": {"type": "number", "description": "Only if the user gives their own electricity rate"},
    "bill_yearly_kwh": {"type": "number", "description": "Only if the user gives the units they used over the last 12 months"},
    "include_ac_choice": {"type": "boolean", "description": "Consider replacing the ACs with inverter ACs. Default true"},
    "include_pv": {"type": "boolean", "description": "Consider rooftop solar (3, 5 or 8 kW). Default true"},
}
# The website's planner considers inverter ACs and solar unless the family turns them off.
_DEFAULT_CHOICES = {"include_ac_choice": True, "include_pv": True}

DECLARATIONS = [
    {
        "name": "recommend_plan",
        "description": "Run the optimiser: the mix of insulation, window size, overhangs, facing, inverter "
        "ACs and rooftop solar with the lowest 10-year cost (upgrades + bills) within the upgrade budget, "
        "for this city and AC habit. Returns simulated energy and assumed costs.",
        "parameters_json_schema": {
            "type": "object",
            "properties": _PLAN_PARAMS,
            "required": ["station", "behaviour", "budget_pkr"],
        },
    },
    {
        "name": "preview_design_change",
        "description": "The user wants to change part of the current design. Returns the bill, energy, "
        "saving and cost before and after. Needs a plan from recommend_plan first.",
        "parameters_json_schema": {
            "type": "object",
            "properties": {
                "facing": {"type": "string", "enum": FACINGS, "description": "New direction the house faces"},
                "window_size": {"type": "string", "enum": list(WINDOWS)},
                "insulation": {"type": "boolean", "description": "true = 50 mm roof and wall insulation"},
                "overhang": {"type": "boolean", "description": "true = 0.75 m window overhangs"},
                "inverter_ac": {"type": "boolean", "description": "true = replace the ACs with inverter ACs"},
                "solar_kw": {"type": "integer", "enum": [0, 3, 5, 8], "description": "Rooftop solar size in kW, 0 = none"},
            },
        },
    },
    {
        "name": "compare_cities",
        "description": "The best new-build plan for the same AC habit and budget in Islamabad, Lahore and Karachi.",
        "parameters_json_schema": {
            "type": "object",
            "properties": {k: _PLAN_PARAMS[k] for k in ("behaviour", "budget_pkr")},
            "required": ["behaviour", "budget_pkr"],
        },
    },
    {
        "name": "compare_facings",
        "description": "The best new-build plan for each of the 8 directions a plot can face, in one city. "
        "Use for 'which direction should my house face' or 'why does the location matter'.",
        "parameters_json_schema": {
            "type": "object",
            "properties": {k: _PLAN_PARAMS[k] for k in ("station", "behaviour", "budget_pkr")},
            "required": ["station", "behaviour", "budget_pkr"],
        },
    },
    {
        "name": "ask_user",
        "description": "Ask the user for details the plan still needs. Ends your turn; `question` is shown to the user.",
        "parameters_json_schema": {
            "type": "object",
            "properties": {
                "needs": {"type": "array", "items": {"type": "string", "enum": NEEDS}},
                "question": {"type": "string"},
            },
            "required": ["needs", "question"],
        },
    },
]


class ToolError(Exception):
    """Shown to the model so it can explain the problem or ask again."""


def _api():
    # Imported late: api.main mounts this package while it is still loading.
    from api import main

    return main


def _request(args) -> RecommendRequest:
    try:
        req = RecommendRequest(**args)
    except ValidationError as err:
        raise ToolError("; ".join(e["msg"] for e in err.errors())) from None
    try:
        _api().supported(req)
    except HTTPException as err:
        raise ToolError(err.detail[0]["msg"]) from None
    return req


def summary(card, tariff):
    opt = card["options"]
    bill = card["annual_bill_pkr_ASSUMPTION"]
    reference_bill = card["reference"]["annual_kwh_SIMULATED"] * tariff
    return dict(
        design_key=card["design_key"],
        facing=opt["orientation"],
        window_share_of_wall_pct=round(opt["wwr"] * 100),
        insulation=opt["roof"],
        overhang=opt["overhang"],
        upgrades=card["option_names"],
        upgrade_cost_pkr_ASSUMPTION=card["incremental_cost_pkr_ASSUMPTION"],
        annual_kwh_SIMULATED=round(card["annual_kwh_SIMULATED"]),
        annual_bill_pkr_ASSUMPTION=round(bill),
        monthly_bill_pkr_ASSUMPTION=round(bill / 12),
        typical_house_annual_bill_pkr_ASSUMPTION=round(reference_bill),
        typical_house_monthly_bill_pkr_ASSUMPTION=round(reference_bill / 12),
        annual_saving_pkr_ASSUMPTION=round(reference_bill - bill),
        saving_pct_SIMULATED=card["saving_pct_SIMULATED"],
        payback_years_ASSUMPTION=card["payback_years_ASSUMPTION"],
        npv_10y_pkr_ASSUMPTION=round(card["npv_10y_pkr_ASSUMPTION"]),
        inverter_acs=(card["ac"] or {}).get("choice") == "inverter_upgrade",
        solar_kw=(card["pv"] or {}).get("kwp", 0),
        solar_units_made_per_year_SIMULATED=round(card["pv"]["yield_kwh_SIMULATED"]) if card["pv"] else None,
        solar_units_exported_per_year_SIMULATED=round(card["pv"]["export_kwh_SIMULATED"]) if card["pv"] else None,
    )


def _tariff(req):
    return engine.settings(req)["tariff_pkr_per_kwh"]


def recommend_plan(args, state):
    req = _request(_DEFAULT_CHOICES | args)
    try:
        result = engine.recommend(req)
    except ValueError as err:
        raise ToolError(str(err)) from None
    tariff = _tariff(req)
    state.recommendation = result
    state.inputs = req.model_dump()
    state.design_key = result["recommended"]["design_key"]
    nxt = result["next_100k"]
    return dict(
        city=CITY[req.station],
        budget_pkr=req.budget_pkr,
        tariff_pkr_per_kwh_ASSUMPTION=tariff,
        recommended=summary(result["recommended"], tariff),
        alternatives=[summary(c, tariff) for c in result["alternatives"]],
        next_100k=nxt,
        note=result["disclaimer"],
        matched_to_bill=result["calibration"],
    )


def _key(facing, wwr, insulated, overhang, inverter=False, kwp=0):
    return (
        f"{facing}-{round(wwr * 100)}-{50 if insulated else 0}-{75 if overhang else 0}"
        + ("-INV" if inverter else "")
        + (f"-PV{kwp}" if kwp else "")
    )


def preview_design_change(args, state):
    if state.inputs is None or state.design_key is None:
        raise ToolError("No plan yet. Run recommend_plan first.")
    inputs = dict(state.inputs)
    envelope, inverter, kwp = engine.parse_key(state.design_key)
    facing, window, thickness, depth = envelope.split("-")
    wwr = int(window) / 100
    if inputs["mode"] == "retrofit" and (
        args.get("facing", facing) != facing
        or WINDOWS.get(args.get("window_size"), wwr) != wwr
    ):
        raise ToolError("In an existing house the facing and window size are fixed")
    new_inverter = bool(args.get("inverter_ac", inverter))
    new_kwp = int(args.get("solar_kw", kwp))
    if new_kwp not in (0, *engine.PV_SIZES):
        raise ToolError("Solar comes in 3, 5 or 8 kW")
    new_key = _key(
        args.get("facing", facing),
        WINDOWS.get(args.get("window_size"), wwr),
        args.get("insulation", thickness == "50"),
        args.get("overhang", depth == "75"),
        new_inverter,
        new_kwp,
    )
    if new_key == state.design_key:
        raise ToolError("That is already the current design")
    # A new build may face any way; the plot facing follows the house.
    if inputs["mode"] == "new_build" and inputs["plot_facing"] is not None:
        inputs["plot_facing"] = new_key.split("-")[0]
    # Asking about inverter ACs or solar brings them into the plan's catalogue.
    if new_inverter or inverter:
        inputs["include_ac_choice"] = True
    if new_kwp or kwp:
        inputs["include_pv"] = True
    req = _request(inputs)
    cards = {c["design_key"]: c for c in engine.cards(req.model_copy(update={"plot_facing": None}))}
    if state.design_key not in cards or new_key not in cards:
        raise ToolError("That design isn't in the catalogue for this plan")
    before, after = cards[state.design_key], cards[new_key]
    tariff = _tariff(req)
    delta = after["annual_bill_pkr_ASSUMPTION"] - before["annual_bill_pkr_ASSUMPTION"]
    state.design_change = dict(
        before=before,
        after=after,
        bill_delta_pkr_ASSUMPTION=round(delta, 2),
        cost_delta_pkr_ASSUMPTION=after["incremental_cost_pkr_ASSUMPTION"]
        - before["incremental_cost_pkr_ASSUMPTION"],
        within_budget=after["incremental_cost_pkr_ASSUMPTION"] <= req.budget_pkr,
    )
    state.inputs = req.model_dump()
    state.design_key = new_key
    return dict(
        before=summary(before, tariff),
        after=summary(after, tariff),
        annual_bill_change_pkr_ASSUMPTION=round(delta),
        monthly_bill_change_pkr_ASSUMPTION=round(delta / 12),
        saving_pct_change_SIMULATED=round(
            after["saving_pct_SIMULATED"] - before["saving_pct_SIMULATED"], 1
        ),
        upgrade_cost_change_pkr_ASSUMPTION=state.design_change["cost_delta_pkr_ASSUMPTION"],
        budget_pkr=req.budget_pkr,
        within_budget=state.design_change["within_budget"],
    )


def compare_cities(args, state):
    main = _api()
    try:
        result = main.compare(main.CityRequest(**(_DEFAULT_CHOICES | args)))
    except ValidationError as err:
        raise ToolError("; ".join(e["msg"] for e in err.errors())) from None
    except HTTPException as err:
        raise ToolError(err.detail[0]["msg"]) from None
    rows = [
        dict(city=CITY[p["inputs"]["station"]], **summary(p["recommended"], p["inputs"]["tariff_pkr_per_kwh"]))
        for p in result["plans"]
    ]
    return dict(ranked_by="annual bill, lowest first", cities=_with_gaps(rows))


def _with_gaps(rows):
    """Rows sorted by bill, each with its gap to the cheapest, so the model never subtracts."""
    best = rows[0]
    for row in rows:
        row["extra_annual_bill_vs_best_pkr_ASSUMPTION"] = (
            row["annual_bill_pkr_ASSUMPTION"] - best["annual_bill_pkr_ASSUMPTION"]
        )
        row["extra_monthly_bill_vs_best_pkr_ASSUMPTION"] = (
            row["monthly_bill_pkr_ASSUMPTION"] - best["monthly_bill_pkr_ASSUMPTION"]
        )
    worst = rows[-1]
    return dict(
        rows=rows,
        spread_annual_bill_pkr_ASSUMPTION=worst["extra_annual_bill_vs_best_pkr_ASSUMPTION"],
        spread_monthly_bill_pkr_ASSUMPTION=worst["extra_monthly_bill_vs_best_pkr_ASSUMPTION"],
    )


def compare_facings(args, state):
    rows = []
    for facing in FACINGS:
        req = _request(_DEFAULT_CHOICES | args | {"plot_facing": facing, "mode": "new_build"})
        try:
            best = engine.recommend(req)["recommended"]
        except ValueError as err:
            raise ToolError(str(err)) from None
        rows.append(summary(best, _tariff(req)))
    rows.sort(key=lambda r: (r["annual_bill_pkr_ASSUMPTION"], r["facing"]))
    return dict(city=CITY[args["station"]], ranked_by="annual bill, lowest first", facings=_with_gaps(rows))


RUN = {
    "recommend_plan": recommend_plan,
    "preview_design_change": preview_design_change,
    "compare_cities": compare_cities,
    "compare_facings": compare_facings,
}
