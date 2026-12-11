"""Optimise a finite catalogue of simulated houses; all runtime queries are offline."""

import csv
from pathlib import Path
from collections import defaultdict

from ortools.sat.python import cp_model

from api.calibration import saving_pct
from src.costs import breakdown, DEFAULTS

STATIONS = {
    "ISB": ("Islamabad", 33.717, 73.100),
    "LHR": ("Lahore", 31.522, 74.404),
    "KHI": ("Karachi", 24.907, 67.161),
}
BEHAVIOURS = {
    "B0": "Whole house all day",
    "B1": "Whole house evenings and nights",
    "B3": "Whole house after work",
}
NOTE = (
    "SIMULATED energy for a 120 m² single-zone reference house. Prices and bills are "
    "illustrative ASSUMPTIONS. Calibrated ranges await paired EnergyPlus BENCHMARK data."
)
TABLE = defaultdict(dict)
WEATHER = set()
with (Path(__file__).resolve().parents[1] / "data/engine/annual.csv").open() as stream:
    for row in csv.DictReader(stream):
        WEATHER.add(
            (
                row.get("weather_source", "Climate.OneBuilding TMYx"),
                row.get("weather_period", "2009-2023"),
            )
        )
        TABLE[row["station"], row["behaviour"]][row["key"]] = tuple(
            float(row[k]) for k in ("heat", "cool", "other", "peak")
        )


if len(WEATHER) != 1:
    raise ValueError("Catalogue must use one common weather source and period")
WEATHER_SOURCE, WEATHER_PERIOD = next(iter(WEATHER))


def options(key):
    facing, window, thickness, depth = key.split("-")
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


def annual(row, cop):
    heat, cool, other, _ = row
    return heat / 3 + cool / cop + other


def cards(req):
    config = settings(req)
    table = TABLE[req.station, req.behaviour]
    result = []
    for key, row in table.items():
        opt = options(key)
        if req.plot_facing and req.plot_facing != opt["orientation"]:
            continue
        if req.mode == "retrofit" and req.current_wwr != opt["wwr"]:
            continue
        reference_window = req.current_wwr if req.mode == "retrofit" else 0.25
        ref_key = f"{opt['orientation']}-{int(reference_window * 100)}-0-0"
        baseline = annual(table[ref_key], config["cop_cool"])
        kwh = annual(row, config["cop_cool"])
        costs = breakdown(opt, req.mode)
        spend = sum(costs.values())
        savings = (baseline - kwh) * config["tariff_pkr_per_kwh"]
        ratio = (1 + config["tariff_escalation_pct"] / 100) / (
            1 + config["discount_rate_pct"] / 100
        )
        pv = sum(
            savings * ratio**year / (1 + config["discount_rate_pct"] / 100)
            for year in range(10)
        )
        # Payback and NPV compare costs to the SAME reference used for energy.
        incremental = spend - sum(breakdown(options(ref_key), req.mode).values())
        result.append(
            dict(
                design_key=key,
                mode=req.mode,
                options=opt,
                option_names=list(costs),
                annual_kwh_SIMULATED=round(kwh, 3),
                annual_bill_pkr_ASSUMPTION=round(kwh * config["tariff_pkr_per_kwh"], 2),
                saving_pct_SIMULATED=round(saving_pct(kwh, baseline), 1),
                confidence="medium",
                saving_range_pct_SIMULATED=None,
                saving_pct_eplus_BENCHMARK=None,
                incremental_cost_pkr_ASSUMPTION=spend,
                spend_breakdown=[
                    dict(item=k, cost_pkr_ASSUMPTION=v) for k, v in costs.items()
                ],
                payback_years_ASSUMPTION=round(max(0, incremental) / savings, 2)
                if savings > 0
                else None,
                npv_10y_pkr_ASSUMPTION=round(pv - incremental, 2),
                peak_cooling_kw_SIMULATED=row[3],
                suggested_ac_tons_SIMULATED=None,
                heat_resilience=None,
                ac=None,
                pv=None,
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
        else "annual_bill_pkr_ASSUMPTION"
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
        next_step = dict(
            adds=[k for k in bigger["option_names"] if k not in best["option_names"]],
            extra_cost_pkr_ASSUMPTION=bigger["incremental_cost_pkr_ASSUMPTION"]
            - best["incremental_cost_pkr_ASSUMPTION"],
            extra_saving_pct_SIMULATED=round(
                100
                * (best["annual_kwh_SIMULATED"] - bigger["annual_kwh_SIMULATED"])
                / best["reference"]["annual_kwh_SIMULATED"],
                1,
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
        disclaimer=NOTE,
    )
