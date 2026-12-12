import pytest
from fastapi.testclient import TestClient

from api.calibration import calibrate, card_uncertainty, saving_pct
from api.main import app
from api.models import RecommendRequest


def test_orientation_reference_saving():
    assert saving_pct(75, 100) == 25
    with pytest.raises(ValueError):
        saving_pct(75, 0)


@pytest.mark.parametrize("behaviour,confidence", [("B2", "lower"), ("B1", "high")])
def test_exact_and_pooled(behaviour, confidence):
    pairs = [(behaviour, "LHR", 0, i) for i in range(11)] + [(behaviour, "KHI", 0, 100)]
    cal = calibrate(pairs)
    result = card_uncertainty(cal, behaviour, "LHR", 40, 30)
    assert result == {
        "confidence": confidence,
        "saving_range_pct_SIMULATED": {"p10": 28, "p50": 30, "p90": 32},
    }
    result = card_uncertainty(cal, behaviour, "ISB", 90, None)
    assert result["saving_range_pct_SIMULATED"] == {
        "p10": 91.1,
        "p50": 95.5,
        "p90": 99.9,
    }
    interval = card_uncertainty(cal, behaviour, "KHI", 90, None)[
        "saving_range_pct_SIMULATED"
    ]
    assert interval["p10"] == interval["p50"] == interval["p90"] == 100


def test_recommend_contract_and_alias():
    client = TestClient(app)
    payload = dict(station="LHR", behaviour="B1", budget_pkr=500000)
    assert RecommendRequest(**payload).method == "cpsat"
    for path in ("/recommend", "/api/recommend"):
        assert client.post(path, json=payload).status_code == 200
        assert client.post(path, json=dict(payload, mode="retrofit")).status_code == 422


client = TestClient(app)
request = dict(station="LHR", behaviour="B1", budget_pkr=500000)


@pytest.mark.parametrize("budget", [0, 64350, 250000, 500000])
def test_budget_and_solver_agreement(budget):
    data = dict(request, budget_pkr=budget)
    result = client.post("/api/recommend", json=data).json()["recommended"]
    exact = client.post("/api/recommend", json=data | {"method": "exhaustive"}).json()[
        "recommended"
    ]
    assert exact == result
    assert (
        sum(v["cost_pkr_ASSUMPTION"] for v in result["spend_breakdown"])
        == result["incremental_cost_pkr_ASSUMPTION"]
        <= budget
    )
    assert (
        client.get("/api/geometry/" + result["design_key"]).json()["options"]
        == result["options"]
    )


def test_city_comparison_and_preview():
    data = {k: v for k, v in request.items() if k != "station"}
    plans = client.post("/api/compare-cities", json=data).json()["plans"]
    bills = [p["recommended"]["annual_bill_pkr_ASSUMPTION"] for p in plans]
    assert len(plans) == 3 and bills == sorted(bills)
    key = client.post("/api/recommend", json=request).json()["recommended"][
        "design_key"
    ]
    edit = request | dict(
        accepted_design_key=key, requested_wwr=0.25, max_bill_increase_pkr=1000000
    )
    result = client.post("/api/revisions/preview", json=edit).json()
    assert result["proposed"]["options"]["wwr"] == 0.25
    assert result["bill_delta_pkr_ASSUMPTION"] == round(
        result["proposed"]["annual_bill_pkr_ASSUMPTION"]
        - result["accepted"]["annual_bill_pkr_ASSUMPTION"],
        2,
    )
    assert (
        client.post(
            "/api/revisions/preview", json=edit | {"max_bill_increase_pkr": 0}
        ).status_code
        == 422
    )
    assert (
        client.post("/api/recommend", json=request).json()["recommended"]
        == result["accepted"]
    )


def test_coverage_and_reference():
    payload = request | dict(mode="retrofit", plot_facing="NE", current_wwr=0.40)
    plan = client.post("/api/recommend", json=payload).json()
    assert plan["recommended"]["options"]["wwr"] == 0.4
    assert plan["reference"]["design_key"] == "NE-40-0-0"
    for missing in [
        dict(floor_area=200),
        dict(budget_scope="total"),
        dict(bill_yearly_kwh=0),
    ]:
        assert client.post("/api/recommend", json=request | missing).status_code == 422
    assert (
        client.post(
            "/api/recommend", json=request | dict(floor_area=1292, area_unit="ft2")
        ).status_code
        == 200
    )
    # 864 Earth Engine rows (B0, B1, B3) + 288 bedroom-only rows (B2).
    assert client.get("/api/health").json()["tables"]["energy_simplified"] == 1152


def test_bill_matching_sets_the_typical_house_to_the_bill():
    data = request | dict(tariff_pkr_per_kwh=69.1, bill_yearly_kwh=6224)
    plan = client.post("/api/recommend", json=data).json()
    assert plan["calibration"]["method"] == "ac_use"
    # Facing left open: matched on the average of the 8 directions, so within a fraction of a unit.
    assert plan["reference"]["annual_kwh_SIMULATED"] == pytest.approx(6224, rel=0.001)
    # Retrofit: the house as it is now is the one matched.
    retrofit = data | dict(mode="retrofit", plot_facing="W", current_wwr=0.25)
    plan = client.post("/api/recommend", json=retrofit).json()
    assert plan["reference"]["design_key"] == "W-25-0-0"
    assert plan["reference"]["annual_kwh_SIMULATED"] == pytest.approx(6224, abs=0.01)
    # A bill below what lights and appliances alone use scales the whole house.
    tiny = client.post("/api/recommend", json=retrofit | dict(bill_yearly_kwh=1500)).json()
    assert tiny["calibration"]["method"] == "whole_house"
    assert tiny["reference"]["annual_kwh_SIMULATED"] == pytest.approx(1500, abs=0.01)
    assert client.post("/api/recommend", json=request).json()["calibration"] is None


def test_next_100k_lists_what_the_bigger_plan_drops():
    # Rs 1 lakh more swaps the window overhangs for 3 kW of solar: the overhangs must be listed as
    # dropped, and the extra cost is the net difference, not the price of the solar.
    data = request | dict(budget_pkr=600000, include_ac_choice=True, include_pv=True)
    plan = client.post("/api/recommend", json=data).json()
    bigger = client.post(
        "/api/recommend", json=data | dict(budget_pkr=data["budget_pkr"] + 100000)
    ).json()["recommended"]
    current, step = plan["recommended"], plan["next_100k"]
    assert "Overhang" in step["drops"] and "Rooftop solar 3 kW" in step["adds"]
    assert step["drops"] == [n for n in current["option_names"] if n not in bigger["option_names"]]
    assert step["adds"] == [n for n in bigger["option_names"] if n not in current["option_names"]]
    assert step["extra_cost_pkr_ASSUMPTION"] == (
        bigger["incremental_cost_pkr_ASSUMPTION"] - current["incremental_cost_pkr_ASSUMPTION"]
    )


@pytest.mark.parametrize("behaviour", ["B1", "B2"])
def test_solar_and_inverter_cards_add_up(behaviour):
    data = request | dict(
        behaviour=behaviour, budget_pkr=2000000, include_ac_choice=True, include_pv=True
    )
    plan = client.post("/api/recommend", json=data).json()
    exact = client.post("/api/recommend", json=data | {"method": "exhaustive"}).json()
    assert plan["recommended"] == exact["recommended"]
    tariff, buyback = (plan["inputs"][k] for k in ("tariff_pkr_per_kwh", "buyback_pkr_per_kwh"))
    points = client.get(
        f"/api/pareto?station=LHR&behaviour={behaviour}&include_ac_choice=true&include_pv=true"
    ).json()["designs"]
    assert len(points) == 96 * 2 * 4
    cards = [plan["recommended"], *plan["alternatives"]]
    assert any(c["pv"] for c in cards)
    for card in cards:
        assert card["confidence"] == ("lower" if behaviour == "B2" else "medium")
        pv_size = card["pv"]["kwp"] if card["pv"] else 0
        assert ("-PV" in card["design_key"]) == bool(pv_size)
        assert not pv_size or card["design_key"].endswith(f"-PV{pv_size}")
        assert ("-INV" in card["design_key"]) == (card["ac"]["choice"] == "inverter_upgrade")
        bill = card["annual_kwh_SIMULATED"] * tariff
        if card["pv"]:
            pv = card["pv"]
            assert pv["self_use_kwh_SIMULATED"] + pv["export_kwh_SIMULATED"] == pytest.approx(
                pv["yield_kwh_SIMULATED"], abs=0.2
            )
            bill -= pv["export_kwh_SIMULATED"] * buyback
        assert card["annual_bill_pkr_ASSUMPTION"] == pytest.approx(bill, abs=5)
        assert sum(s["cost_pkr_ASSUMPTION"] for s in card["spend_breakdown"]) == card[
            "incremental_cost_pkr_ASSUMPTION"
        ]
        geometry = client.get("/api/geometry/" + card["design_key"]).json()
        assert geometry["options"] == card["options"]
    assert client.get("/api/geometry/NW-15-50-75-PV4").status_code == 404


def test_budget_is_left_unspent_when_nothing_pays_back():
    # Bedroom-only cooling barely uses the envelope: the optimiser stops spending there.
    plan = client.post("/api/recommend", json=request | dict(behaviour="B2")).json()
    best = plan["recommended"]
    feasible = [best, *plan["alternatives"]]
    assert best["ten_year_cost_pkr_ASSUMPTION"] == min(
        c["ten_year_cost_pkr_ASSUMPTION"] for c in feasible
    )
    assert best["incremental_cost_pkr_ASSUMPTION"] < request["budget_pkr"]


def test_fixture_and_pareto():
    import json
    from pathlib import Path

    fixture = json.loads(
        (
            Path(__file__).resolve().parents[2]
            / "contracts/fixtures/lahore-b1-500000.json"
        ).read_text()
    )
    assert (
        client.post("/api/recommend", json=fixture["request"]).json()
        == fixture["response"]
    )
    points = client.get("/api/pareto?station=LHR&behaviour=B1").json()["points"]
    assert points
    for first, second in zip(points, points[1:]):
        assert first["annual_kwh_SIMULATED"] > second["annual_kwh_SIMULATED"]
        assert (
            first["incremental_cost_pkr_ASSUMPTION"]
            < second["incremental_cost_pkr_ASSUMPTION"]
        )


def test_pareto_lists_every_design_with_requested_cop():
    base = client.get("/api/pareto?station=LHR&behaviour=B1").json()
    assert len(base["designs"]) == 96
    assert all(p in base["designs"] for p in base["points"])
    efficient = client.get("/api/pareto?station=LHR&behaviour=B1&cop_cool=6").json()
    assert (
        efficient["points"][-1]["annual_kwh_SIMULATED"]
        < base["points"][-1]["annual_kwh_SIMULATED"]
    )
    assert client.get("/api/pareto?station=LHR&behaviour=B1&cop_cool=0").status_code == 422
