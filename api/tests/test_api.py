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
        dict(behaviour="B2"),
        dict(floor_area=200),
        dict(include_pv=True),
        dict(budget_scope="total"),
    ]:
        assert client.post("/api/recommend", json=request | missing).status_code == 422
    assert (
        client.post(
            "/api/recommend", json=request | dict(floor_area=1292, area_unit="ft2")
        ).status_code
        == 200
    )
    assert client.get("/api/health").json()["tables"]["energy_simplified"] == 864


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
