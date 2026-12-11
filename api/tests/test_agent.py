"""Chat agent: Gemini is replaced by a scripted fake; the engine underneath is real."""

import json

import pytest
from fastapi.testclient import TestClient
from google.genai import errors, types

import agent.router as router
from agent.grounding import ungrounded
from api.main import app
from api.models import RecommendRequest
from src import engine

client = TestClient(app)
PLAN = dict(station="LHR", behaviour="B1", budget_pkr=500000)


def call(name, **args):
    part = types.Part(function_call=types.FunctionCall(name=name, args=args))
    return types.GenerateContentResponse(
        candidates=[types.Candidate(content=types.Content(role="model", parts=[part]))]
    )


def text(reply):
    return types.GenerateContentResponse(
        candidates=[types.Candidate(content=types.Content(role="model", parts=[types.Part(text=reply)]))]
    )


def last_tool_result(contents):
    return contents[-1].parts[0].function_response.response


class Fake:
    """Plays one scripted response per generate_content call; a callable step sees the contents."""

    def __init__(self, *script):
        self.script = list(script)
        self.models = self

    def generate_content(self, model, contents, config):
        step = self.script.pop(0)
        if isinstance(step, Exception):
            raise step
        return step(contents) if callable(step) else step


def chat(monkeypatch, *script, **body):
    fake = Fake(*script)
    monkeypatch.setattr(router, "client", lambda: fake)
    response = client.post("/api/agent/chat", json={"message": "hi", **body})
    assert not fake.script, "not every scripted Gemini response was used"
    return response


def test_plan_reply_quotes_engine_numbers(monkeypatch):
    def reply(contents):
        best = last_tool_result(contents)["recommended"]
        return text(f"Monthly bill about Rs {best['monthly_bill_pkr_ASSUMPTION']:,}, saving {best['saving_pct_SIMULATED']}%.")

    body = chat(monkeypatch, call("recommend_plan", **PLAN), reply).json()
    expected = engine.recommend(RecommendRequest(**PLAN))["recommended"]
    assert body["recommendation"]["recommended"]["design_key"] == expected["design_key"]
    assert body["plan"]["design_key"] == expected["design_key"]
    assert body["grounding_ok"] is True and body["numbers_checked"] >= 2
    assert body["tool_calls"] == [dict(name="recommend_plan", args=PLAN)]


@pytest.mark.parametrize("rewrite,ok", [("Your bill goes down; see the plan.", True), ("It drops by Rs 7,777,777.", False)])
def test_invented_number_gets_one_rewrite(monkeypatch, rewrite, ok):
    body = chat(
        monkeypatch, call("recommend_plan", **PLAN), text("It drops by Rs 7,777,777 a year."), text(rewrite)
    ).json()
    assert body["reply"] == rewrite
    assert body["grounding_ok"] is ok


def test_ask_user_returns_needs(monkeypatch):
    body = chat(monkeypatch, call("ask_user", needs=["budget_pkr", "colour"], question="What is your budget?")).json()
    assert body["reply"] == "What is your budget?"
    assert body["needs"] == ["budget_pkr"]
    assert body["plan"] is None and body["tool_calls"] == []


def test_design_change_matches_engine(monkeypatch):
    best = engine.recommend(RecommendRequest(**PLAN))["recommended"]
    size = "large" if best["options"]["wwr"] != 0.4 else "small"
    plan = dict(inputs=PLAN, design_key=best["design_key"])

    def reply(contents):
        change = last_tool_result(contents)
        return text(f"Your yearly bill changes by Rs {change['annual_bill_change_pkr_ASSUMPTION']:,}.")

    body = chat(monkeypatch, call("preview_design_change", window_size=size), reply, plan=plan).json()
    cards = {c["design_key"]: c for c in engine.cards(RecommendRequest(**PLAN))}
    facing, _, insulation, overhang = best["design_key"].split("-")
    new_key = f"{facing}-{round(dict(large=40, small=15)[size])}-{insulation}-{overhang}"
    change = body["design_change"]
    assert change["after"]["design_key"] == new_key == body["plan"]["design_key"]
    assert change["bill_delta_pkr_ASSUMPTION"] == pytest.approx(
        cards[new_key]["annual_bill_pkr_ASSUMPTION"] - cards[best["design_key"]]["annual_bill_pkr_ASSUMPTION"], abs=0.01
    )
    assert body["grounding_ok"] is True


def test_tool_errors_reach_the_model(monkeypatch):
    seen = {}

    def reply(contents):
        seen.update(last_tool_result(contents))
        return text("Bedroom-only cooling isn't modelled yet.")

    body = chat(monkeypatch, call("recommend_plan", **(PLAN | {"behaviour": "B2"})), reply).json()
    assert "zoned model" in seen["error"]
    assert body["recommendation"] is None


def test_plan_from_a_link_is_checked(monkeypatch):
    # A chat opened from a results link carries the design key; a malformed one is refused outright.
    bad = client.post("/api/agent/chat", json={"message": "hi", "plan": dict(inputs=PLAN, design_key="XX-1-2-3")})
    assert bad.status_code == 422
    # A retrofit with medium windows can't hold a small-window design; the model is told, nothing crashes.
    retrofit = PLAN | {"mode": "retrofit", "plot_facing": "S", "current_wwr": 0.25}
    seen = {}

    def reply(contents):
        seen.update(last_tool_result(contents))
        return text("That design doesn't fit this house.")

    body = chat(
        monkeypatch, call("preview_design_change", overhang=True), reply,
        plan=dict(inputs=retrofit, design_key="S-15-0-0"),
    ).json()
    assert "catalogue" in seen["error"] and body["design_change"] is None


def gemini_error(code, status):
    return errors.APIError(code, {"error": {"code": code, "status": status, "message": "test"}})


MODELS = list(dict.fromkeys([router.MODEL, *router.FALLBACKS]))


def test_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    response = client.post("/api/agent/chat", json={"message": "hi"})
    assert response.status_code == 503 and "Gemini API key" in response.json()["detail"]


def test_unavailable_model_falls_back_to_the_next(monkeypatch):
    body = chat(
        monkeypatch, gemini_error(503, "UNAVAILABLE"), call("ask_user", needs=["station"], question="Which city?")
    ).json()
    assert body["model"] == MODELS[1] and body["needs"] == ["station"]


@pytest.mark.parametrize(
    "code,status,http,text", [(429, "RESOURCE_EXHAUSTED", 503, "limit"), (503, "UNAVAILABLE", 502, "503 UNAVAILABLE")]
)
def test_every_model_failing(monkeypatch, code, status, http, text):
    response = chat(monkeypatch, *[gemini_error(code, status) for _ in MODELS])
    assert response.status_code == http and text in response.json()["detail"]


@pytest.mark.parametrize(
    "reply,allowed,bad",
    [
        ("Budget Rs 5 lakh, bill about Rs 3.6 lakh, 3 upgrades", [500000, 362450], []),
        ("Rs 7 lakh", [500000], [700000]),
        ("بجٹ ۵ لاکھ", [500000], []),
        ("Saving 23% (Rs 1,23,456)", [23.4, 123456], []),
        ("Saving 31%", [23.4], [31]),
    ],
)
def test_grounding(reply, allowed, bad):
    assert ungrounded(reply, allowed) == bad
