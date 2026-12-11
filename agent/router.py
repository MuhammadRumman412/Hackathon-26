"""POST /api/agent/chat: Gemini with function calling over the planning engine, plus a number check."""

import json
import os
import sys
import uuid
from typing import Literal

from fastapi import APIRouter, HTTPException
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field

from agent import tools
from agent.grounding import numbers, ungrounded
from api.models import RecommendRequest

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
# Free-tier models with their own quotas; a turn that fails on one model is rerun on the next.
FALLBACKS = ["gemini-3.6-flash", "gemini-2.5-flash"]
MAX_ROUNDS = 6
HISTORY_TURNS = 12

router = APIRouter()

SYSTEM = """You are Climate Plot's home energy assistant for Pakistani families.
You help a family decide which upgrades (roof and wall insulation, window size, window overhangs,
which way the house faces) cut their electricity bill most within an upgrade budget.

Tools are your only source of numbers. Rules:
- Never invent or work out a number yourself. Quote numbers exactly as a tool returned them
  (rounding to "about Rs 3.6 lakh" is fine). If a tool gave no number for something, say so.
- Energy is SIMULATED for a 120 m² (about 1,292 ft², roughly 5 marla) reference house.
  Prices and bills are ASSUMPTIONS (flat tariff unless the user gave theirs). Say "simulated"
  and "assumed" where it matters. Never promise savings: no "you will save".
- No structural advice. Only these cities are modelled: Islamabad, Lahore, Karachi.
  For any other city or house size, say it isn't modelled yet.
- AC habits: B0 all day whole house; B1 evenings and nights (6 pm to 8 am) whole house;
  B2 only bedrooms at night is NOT supported yet (needs a bedroom model): say so and offer B1 or B3;
  B3 both working, AC from 6 pm to midnight.
- Money words: 1 lakh = 100,000; 1 crore = 10,000,000. The budget is for upgrades only.
- To run a plan you need city, AC habit and budget. If any is missing, call ask_user
  (one short question, may ask for several things at once). Retrofit (existing house) also needs
  the direction the house faces and its current window size (small, medium or large).
- When the user dislikes part of the current design (windows, facing, insulation, overhangs),
  call preview_design_change and tell them how the bill and saving change, and whether it still fits the budget.
- For "which direction" or "why this location" questions, call compare_facings or compare_cities
  and explain in plain words using the sun: west walls take the hot 2 to 6 pm sun, overhangs block
  high summer sun on south windows.
- Keep replies short: at most about 120 words, plain words. The chat shows plain text: no markdown
  (no **bold**, no # headings, no tables); use "- " for a list.
- For differences between options, quote the extra_* / spread_* / *_change_* fields; never subtract yourself.
"""

LANGUAGE = {
    "en": "Reply in English, or in Roman Urdu if the user writes Roman Urdu.",
    "ur": "Reply in Urdu script (اردو). Keep numbers in Western digits.",
}


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=4000)


class PlanState(BaseModel):
    inputs: RecommendRequest
    design_key: str = Field(pattern=r"^(N|NE|E|SE|S|SW|W|NW)-(15|25|40)-(0|50)-(0|75)$")


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=2000)
    locale: Literal["en", "ur"] = "en"
    history: list[Turn] = []
    plan: PlanState | None = None


class State:
    def __init__(self, plan: PlanState | None):
        self.inputs = plan.inputs.model_dump() if plan else None
        self.design_key = plan.design_key if plan else None
        self.recommendation = None
        self.design_change = None


def client() -> genai.Client:
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise HTTPException(503, "The chat assistant isn't set up yet: the server has no Gemini API key.")
    return genai.Client(api_key=key)


class _Failed(Exception):
    def __init__(self, err: errors.APIError):
        super().__init__(f"{err.code} {err.status}")
        self.code, self.status = err.code, err.status


def _config(system: str, model: str) -> types.GenerateContentConfig:
    thinking = (
        types.ThinkingConfig(thinking_budget=0)
        if model.startswith("gemini-2")
        else types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)
    )
    return types.GenerateContentConfig(
        system_instruction=system,
        tools=[types.Tool(function_declarations=[types.FunctionDeclaration(**d) for d in tools.DECLARATIONS])],
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        thinking_config=thinking,
        temperature=0.3,
    )


def _system(req: ChatRequest, state: State) -> str:
    plan = "No plan yet."
    if state.inputs:
        plan = json.dumps(dict(inputs=state.inputs, current_design_key=state.design_key))
    return f"{SYSTEM}\n{LANGUAGE[req.locale]}\nCurrent plan: {plan}"


def _generate(gemini, model, contents, config):
    try:
        return gemini.models.generate_content(model=model, contents=contents, config=config)
    except errors.APIError as err:
        # Runtime logs keep Gemini's own message; the user sees only its status.
        print(f"Gemini error on {model}: {err.code} {err.status}: {err.message}", file=sys.stderr)
        raise _Failed(err) from None


@router.post("/chat")
def chat(req: ChatRequest):
    gemini = client()
    failures = []
    for model in dict.fromkeys([MODEL, *FALLBACKS]):
        try:
            return _turn(req, gemini, model)
        except _Failed as err:
            failures.append(err)
    if all(f.code == 429 for f in failures):
        raise HTTPException(
            503, "The assistant has hit Gemini's free-tier limit. Try again in a minute, or use the planner."
        )
    last = failures[-1]
    raise HTTPException(
        502, f"The assistant couldn't reach Gemini ({last.code} {last.status}). Try again in a moment."
    )


def _turn(req: ChatRequest, gemini, model: str) -> dict:
    state = State(req.plan)
    config = _config(_system(req, state), model)
    # Gemini wants alternating turns; a failed request leaves two user turns in a row, so merge them.
    contents: list[types.Content] = []
    for role, text in [
        *(("user" if t.role == "user" else "model", t.text) for t in req.history[-HISTORY_TURNS:]),
        ("user", req.message),
    ]:
        if contents and contents[-1].role == role:
            contents[-1].parts.append(types.Part(text=text))
        else:
            contents.append(types.Content(role=role, parts=[types.Part(text=text)]))
    while contents[0].role == "model":  # cut history must start with the user
        contents.pop(0)

    # Numbers the reply may use: tool results, what the user said, earlier replies, the rules above.
    sources = [config.system_instruction, req.message, *(t.text for t in req.history)]
    calls, needs, reply = [], [], None
    for _ in range(MAX_ROUNDS):
        response = _generate(gemini, model, contents, config)
        if not response.function_calls:
            reply = response.text or ""
            break
        contents.append(response.candidates[0].content)
        parts = []
        for call in response.function_calls:
            args = dict(call.args or {})
            if call.name == "ask_user":
                needs = [n for n in args.get("needs", []) if n in tools.NEEDS]
                reply = str(args.get("question", ""))
                break
            calls.append(dict(name=call.name, args=args))
            run = tools.RUN.get(call.name)
            try:
                result = run(args, state) if run else {"error": f"Unknown tool {call.name}"}
            except tools.ToolError as err:
                result = {"error": str(err)}
            sources.append(json.dumps(result))
            parts.append(types.Part.from_function_response(name=call.name, response=result))
        if reply is not None:
            break
        contents.append(types.Content(role="user", parts=parts))
    if reply is None:
        raise HTTPException(502, "The assistant didn't finish its answer. Try rephrasing.")

    allowed = [n for s in sources for n in numbers(s)]
    bad = ungrounded(reply, allowed)
    if bad and not needs:
        # One rewrite; the model sees exactly which numbers had no source.
        contents += [
            types.Content(role="model", parts=[types.Part(text=reply)]),
            types.Content(
                role="user",
                parts=[types.Part(text=(
                    "Check failed: these numbers in your reply are not in any tool result: "
                    f"{', '.join(f'{n:g}' for n in bad)}. Rewrite the same reply using only numbers "
                    "from the tool results, or without those numbers. Do not call tools."
                ))],
            ),
        ]
        try:
            retry = _generate(gemini, model, contents, config)
        except _Failed:
            retry = None  # keep the first reply, flagged
        if retry is not None and not retry.function_calls and retry.text:
            reply = retry.text
            bad = ungrounded(reply, allowed)

    # The chat renders plain text; stray bold markers would show as asterisks.
    reply = reply.replace("**", "")
    return dict(
        session_id=req.session_id or uuid.uuid4().hex,
        reply=reply,
        tool_calls=calls,
        recommendation=state.recommendation,
        design_change=state.design_change,
        plan=dict(inputs=state.inputs, design_key=state.design_key) if state.inputs else None,
        needs=needs,
        grounding_ok=not bad,
        numbers_checked=len(numbers(reply)),
        model=model,
    )
