"""Optimise a finite catalogue of simulated houses; all runtime queries are offline."""

import csv
import re
from pathlib import Path
from collections import defaultdict

from ortools.sat.python import cp_model

from api.calibration import saving_pct
from src.costs import (
    AC_UNIT_PRICE,
    AC_UNITS,
    DEFAULTS,
    INVERTER_COP,
    PV_PRICE_PER_KWP,
    PV_SIZES,
    breakdown,
)

STATIONS = {
    "ISB": ("Islamabad", 33.717, 73.100),
    "LHR": ("Lahore", 31.522, 74.404),
    "KHI": ("Karachi", 24.907, 67.161),
}
BEHAVIOURS = {
    "B0": "Whole house all day",
    "B1": "Whole house evenings and nights",
    "B2": "Only bedrooms at night",
    "B3": "Whole house after work",
}
FACINGS = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")
# Envelope "NW-15-50-75" (facing, window %, insulation mm, overhang cm), then optional
# "-INV" (inverter ACs) and "-PV5" (5 kWp of rooftop solar).
KEY_PATTERN = r"^(N|NE|E|SE|S|SW|W|NW)-(15|25|40)-(0|50)-(0|75)(-INV)?(-PV(3|5|8))?$"
NOTE = (
    "SIMULATED energy for a 120 m² single-zone reference house (bedroom-only use: a two-bedroom "
    "zone). Prices and bills are illustrative ASSUMPTIONS. Calibrated ranges await paired "
    "EnergyPlus BENCHMARK data."
)
DATA = Path(__file__).resolve().parents[1] / "data/engine"


def _rows(name):
    with (DATA / name).open() as stream:
        return list(csv.DictReader(stream))


def _source(row):
    return (
        row.get("weather_source", "Climate.OneBuilding TMYx"),
        row.get("weather_period", "2009-2023"),
    )


TABLE = defaultdict(dict)
_sources = defaultdict(set)
for row in _rows("annual.csv") + _rows("bedrooms.csv"):
    _sources[row["behaviour"]].add(_source(row))
    TABLE[row["station"], row["behaviour"]][row["key"]] = tuple(
        float(row[k]) for k in ("heat", "cool", "other", "peak")
    )
if any(len(s) != 1 for s in _sources.values()):
    raise ValueError("Each AC habit must use one weather source and period")
WEATHER_BY_BEHAVIOUR = {
    b: dict(source=s, period=p) for b, ((s, p),) in sorted(_sources.items())
}
WEATHER_SOURCE, WEATHER_PERIOD = next(iter(_sources["B0"]))

# Rooftop solar: yearly panel output per station and size, and how much of it the house uses itself.
SOLAR = defaultdict(dict)
YIELD = defaultdict(dict)
_solar_sources = set()
for row in _rows("solar.csv"):
    _solar_sources.add(_source(row))
    kwp = int(row["kwp"])
    SOLAR[row["station"], row["behaviour"]][row["key"], row["ac"], kwp] = float(row["self_kwh"])
    YIELD[row["station"]][kwp] = float(row["yield_kwh"])
if len(_solar_sources) != 1:
    raise ValueError("Solar table must use one weather source and period")
(_s, _p), = _solar_sources
SOLAR_WEATHER = dict(source=_s, period=_p)


def parse_key(key):
    """(envelope key, inverter ACs?, kWp of solar) for a design key; ValueError if it isn't one."""
    match = re.match(KEY_PATTERN, key)
    if not match:
        raise ValueError("Unknown design key")
    return "-".join(match.groups()[:4]), match.group(5) is not None, int(match.group(7) or 0)


def options(key):
    facing, window, thickness, depth = key.split("-")[:4]
    layer = "50 mm insulation" if thickness == "50" else "uninsulated"
    return dict(
        orientation=facing,
        wwr=int(window) / 100,
        wall=layer,
        roof=layer,
        glazing="single clear",
        overhang="0.75 m" if depth == "75" else "none",
    )


def settings(req):
    return {
        name: default if getattr(req, name) is None else getattr(req, name)
        for name, default in DEFAULTS.items()
    }


def energy(row, cop, cal=None):
    """Yearly electricity (kWh): heating and AC, scaled to the family's bill when one was given."""
    heat, cool, other, _ = row
    ac, rest = (cal["ac_factor"], cal["other_factor"]) if cal else (1.0, 1.0)
    return ac * (heat / 3 + cool / cop) + rest * other


def annual(row, cop):
    return energy(row, cop)


def calibration(req, table, cop):
    """Match the typical house to the family's own yearly units from their bill.

    The gap between a real family and the reference house is mostly AC use (rooms, hours,
    thermostat), so the heating and AC part is scaled and lights and appliances are kept. A bill
    below what lights and appliances alone use scales the whole house instead."""
    if req.bill_yearly_kwh is None:
        return None
    if req.mode == "retrofit":
        keys = [f"{req.plot_facing}-{int(req.current_wwr * 100)}-0-0"]
    else:
        keys = [f"{f}-25-0-0" for f in ([req.plot_facing] if req.plot_facing else FACINGS)]
    hvac = sum(table[k][0] / 3 + table[k][1] / cop for k in keys) / len(keys)
    other = sum(table[k][2] for k in keys) / len(keys)
    bill = req.bill_yearly_kwh
    if bill - other >= 0.1 * hvac:
        ac, rest, method = (bill - other) / hvac, 1.0, "ac_use"
    else:
        ac = rest = bill / (hvac + other)
        method = "whole_house"
    return dict(
        bill_yearly_kwh=bill,
        model_yearly_kwh_SIMULATED=round(hvac + other, 1),
        ac_factor=ac,
        other_factor=rest,
        method=method,
        note=(
            "The typical house is scaled so it uses the same units a year as your bill. "
            + (
                "Its heating and AC part was scaled; lights and appliances were kept."
                if method == "ac_use"
                else "Your bill is below what the model's lights and appliances use, so the "
                "whole house was scaled."
            )
        ),
    )


def cards(req):
    config = settings(req)
    tariff, buyback, cop = (
        config["tariff_pkr_per_kwh"],
        config["buyback_pkr_per_kwh"],
        config["cop_cool"],
    )
    table = TABLE[req.station, req.behaviour]
    solar = SOLAR[req.station, req.behaviour]
    cal = calibration(req, table, cop)
    acs = ("keep", "inverter") if req.include_ac_choice else ("keep",)
    sizes = (0, *PV_SIZES) if req.include_pv else (0,)
    ratio = (1 + config["tariff_escalation_pct"] / 100) / (
        1 + config["discount_rate_pct"] / 100
    )
    result = []
    for key, row in table.items():
        opt = options(key)
        if req.plot_facing and req.plot_facing != opt["orientation"]:
            continue
        if req.mode == "retrofit" and req.current_wwr != opt["wwr"]:
            continue
        reference_window = req.current_wwr if req.mode == "retrofit" else 0.25
        ref_key = f"{opt['orientation']}-{int(reference_window * 100)}-0-0"
        baseline = energy(table[ref_key], cop, cal)
        reference_bill = baseline * tariff
        # Payback and NPV compare costs to the SAME reference used for energy.
        reference_spend = sum(breakdown(options(ref_key), req.mode).values())
        for ac in acs:
            ac_cop = INVERTER_COP if ac == "inverter" else cop
            use = energy(row, ac_cop, cal)
            uncalibrated = energy(row, ac_cop)
            for kwp in sizes:
                costs = breakdown(opt, req.mode)
                if ac == "inverter":
                    costs["Inverter ACs"] = AC_UNITS[req.behaviour] * AC_UNIT_PRICE[req.mode]
                self_use = export = 0.0
                pv = None
                if kwp:
                    made = YIELD[req.station][kwp]
                    # Self-use was simulated hour by hour for the uncalibrated house; a smaller
                    # calibrated demand is scaled down with it, which can only under-count self-use.
                    self_use = min(solar[key, ac, kwp] * use / uncalibrated, made, use)
                    export = made - self_use
                    costs[f"Rooftop solar {kwp} kW"] = kwp * PV_PRICE_PER_KWP
                    pv = dict(
                        kwp=kwp,
                        cost_pkr_ASSUMPTION=kwp * PV_PRICE_PER_KWP,
                        yield_kwh_SIMULATED=round(made, 1),
                        self_use_kwh_SIMULATED=round(self_use, 1),
                        export_kwh_SIMULATED=round(export, 1),
                        buyback_pkr_per_kwh_ASSUMPTION=buyback,
                        note=(
                            "South-facing panels at 20°, output simulated hour by hour from the "
                            "year's weather. Units the house uses itself save the full price; "
                            f"exported units earn Rs {buyback:g} each (net billing, assumed)."
                        ),
                    )
                grid = use - self_use
                bill = grid * tariff - export * buyback
                spend = sum(costs.values())
                savings = reference_bill - bill
                years = sum(
                    ratio**year / (1 + config["discount_rate_pct"] / 100) for year in range(10)
                )
                present = savings * years
                incremental = spend - reference_spend
                design_key = key + ("-INV" if ac == "inverter" else "") + (f"-PV{kwp}" if kwp else "")
                result.append(
                    dict(
                        design_key=design_key,
                        mode=req.mode,
                        options=opt,
                        option_names=list(costs),
                        annual_kwh_SIMULATED=round(grid, 3),
                        annual_bill_pkr_ASSUMPTION=round(bill, 2),
                        saving_pct_SIMULATED=round(saving_pct(grid, baseline), 1),
                        confidence="lower" if req.behaviour == "B2" else "medium",
                        saving_range_pct_SIMULATED=None,
                        saving_pct_eplus_BENCHMARK=None,
                        incremental_cost_pkr_ASSUMPTION=spend,
                        spend_breakdown=[
                            dict(item=k, cost_pkr_ASSUMPTION=v) for k, v in costs.items()
                        ],
                        payback_years_ASSUMPTION=round(max(0, incremental) / savings, 2)
                        if savings > 0
                        else None,
                        npv_10y_pkr_ASSUMPTION=round(present - incremental, 2),
                        # What the upgrades plus ten years of bills cost; the optimiser minimises it,
                        # so a rupee only goes where it earns itself back.
                        ten_year_cost_pkr_ASSUMPTION=round(spend + bill * years, 2),
                        peak_cooling_kw_SIMULATED=row[3],
                        suggested_ac_tons_SIMULATED=None,
                        heat_resilience=None,
                        ac=dict(
                            choice="inverter_upgrade" if ac == "inverter" else "keep_existing",
                            cop_ASSUMPTION=ac_cop,
                            cost_pkr_ASSUMPTION=costs.get("Inverter ACs", 0),
                            units=AC_UNITS[req.behaviour],
                        )
                        if req.include_ac_choice
                        else None,
                        pv=pv,
                        reference=dict(
                            design_key=ref_key, annual_kwh_SIMULATED=round(baseline, 3)
                        ),
                    )
                )
    return result


def rank(req, card):
    objective = (
        "annual_kwh_SIMULATED"
        if req.objective == "grid_kwh"
        else "ten_year_cost_pkr_ASSUMPTION"
    )
    return card[objective], card["incremental_cost_pkr_ASSUMPTION"], card["design_key"]


def choose(req, candidates, budget):
    feasible = [c for c in candidates if c["incremental_cost_pkr_ASSUMPTION"] <= budget]
    if not feasible:
        return None
    if req.method == "exhaustive":
        return min(feasible, key=lambda c: rank(req, c))
    # Lexicographic objective encoded as integer rank for deterministic ties.
    ordered = sorted(candidates, key=lambda c: rank(req, c))
    model = cp_model.CpModel()
    flags = [model.new_bool_var(c["design_key"]) for c in ordered]
    model.add_exactly_one(flags)
    for flag, card in zip(flags, ordered):
        if card["incremental_cost_pkr_ASSUMPTION"] > budget:
            model.add(flag == 0)
    model.minimize(sum(i * f for i, f in enumerate(flags)))
    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    if solver.solve(model) != cp_model.OPTIMAL:
        raise RuntimeError("Catalogue optimization failed")
    return next(c for c, f in zip(ordered, flags) if solver.value(f))


def recommend(req, window=None):
    candidates = [
        c for c in cards(req) if window is None or c["options"]["wwr"] == window
    ]
    best = choose(req, candidates, req.budget_pkr)
    if best is None:
        raise ValueError("No design fits the requested budget and fixed features")
    bigger = choose(req, candidates, req.budget_pkr + 100000)
    next_step = None
    if rank(req, bigger)[0] < rank(req, best)[0]:
        # The bigger plan can swap an option out as well as add one; the cost is the net difference.
        next_step = dict(
            adds=[k for k in bigger["option_names"] if k not in best["option_names"]],
            drops=[k for k in best["option_names"] if k not in bigger["option_names"]],
            extra_cost_pkr_ASSUMPTION=bigger["incremental_cost_pkr_ASSUMPTION"]
            - best["incremental_cost_pkr_ASSUMPTION"],
            extra_saving_pct_SIMULATED=round(
                100
                * (best["annual_kwh_SIMULATED"] - bigger["annual_kwh_SIMULATED"])
                / best["reference"]["annual_kwh_SIMULATED"],
                1,
            ),
            extra_saving_pkr_per_year_ASSUMPTION=round(
                best["annual_bill_pkr_ASSUMPTION"] - bigger["annual_bill_pkr_ASSUMPTION"]
            ),
        )
    feasible = sorted(
        (
            c
            for c in candidates
            if c["incremental_cost_pkr_ASSUMPTION"] <= req.budget_pkr and c != best
        ),
        key=lambda c: rank(req, c),
    )
    return dict(
        api_version="2.0",
        inputs=req.model_dump() | settings(req),
        recommended=best,
        alternatives=feasible[:3],
        reference=best["reference"],
        next_100k=next_step,
        conventional_rules_result=None,
        calibration=calibration(req, TABLE[req.station, req.behaviour], settings(req)["cop_cool"]),
        disclaimer=NOTE,
    )
