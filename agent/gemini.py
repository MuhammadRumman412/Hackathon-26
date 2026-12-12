"""Shared Gemini access: the client, model fallback and error messages for every agent route."""

import os
import sys
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import TypeVar
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException
from google import genai
from google.genai import errors, types

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
# Free-tier models, each with its own daily quota (only about 20 requests a day for the Flash models),
# so work that fails on one model is redone on the next. Retired models (404) are skipped the same way.
FALLBACKS = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen"]
MODELS = list(dict.fromkeys([MODEL, *FALLBACKS]))

T = TypeVar("T")


def client() -> genai.Client:
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise HTTPException(503, "Gemini isn't set up on this server yet: there is no Gemini API key.")
    return genai.Client(api_key=key)


class Failed(Exception):
    def __init__(self, err: errors.APIError):
        super().__init__(f"{err.code} {err.status}")
        self.code, self.status = err.code, err.status


def thinking(model: str, level: types.ThinkingLevel = types.ThinkingLevel.LOW) -> types.ThinkingConfig:
    # Gemini 2.x takes a token budget; 3.x and later take a level.
    if model.startswith("gemini-2"):
        return types.ThinkingConfig(thinking_budget=0)
    return types.ThinkingConfig(thinking_level=level)


def generate(gemini, model, contents, config):
    try:
        return gemini.models.generate_content(model=model, contents=contents, config=config)
    except errors.APIError as err:
        # Runtime logs keep Gemini's own message; the user sees only its status.
        print(f"Gemini error on {model}: {err.code} {err.status}: {err.message}", file=sys.stderr)
        raise Failed(err) from None


def _quota_reset() -> str:
    """Free-tier daily quotas reset at midnight US Pacific time; say when that is in Pakistan."""
    try:
        pacific, karachi = ZoneInfo("America/Los_Angeles"), ZoneInfo("Asia/Karachi")
    except ZoneInfoNotFoundError:
        return "at midnight US Pacific time"
    midnight = (datetime.now(pacific) + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    local = midnight.astimezone(karachi)
    return f"at {local.hour % 12 or 12} {'am' if local.hour < 12 else 'pm'} Pakistan time"


def with_fallback(work: Callable[[str], T], models: list[str] = MODELS) -> T:
    """Run `work(model)` on each model in turn until one finishes."""
    failures = []
    for model in models:
        try:
            return work(model)
        except Failed as err:
            failures.append(err)
    # Out of quota everywhere (retired models aside): say so plainly instead of showing the last model's 404.
    if any(f.code == 429 for f in failures) and all(f.code in (404, 429) for f in failures):
        raise HTTPException(
            503, f"Gemini's free daily limit is used up. It resets {_quota_reset()}; the planner still works meanwhile."
        )
    last = failures[-1]
    raise HTTPException(502, f"Couldn't reach Gemini ({last.code} {last.status}). Try again in a moment.")
