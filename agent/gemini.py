"""Shared Gemini access: the client, model fallback and error messages for every agent route."""

import os
import sys
from collections.abc import Callable
from typing import TypeVar

from fastapi import HTTPException
from google import genai
from google.genai import errors, types

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
# Free-tier models with their own quotas; work that fails on one model is redone on the next.
FALLBACKS = ["gemini-3.6-flash", "gemini-2.5-flash"]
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


def thinking(model: str) -> types.ThinkingConfig:
    # Gemini 2.x takes a token budget; 3.x and later take a level.
    if model.startswith("gemini-2"):
        return types.ThinkingConfig(thinking_budget=0)
    return types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)


def generate(gemini, model, contents, config):
    try:
        return gemini.models.generate_content(model=model, contents=contents, config=config)
    except errors.APIError as err:
        # Runtime logs keep Gemini's own message; the user sees only its status.
        print(f"Gemini error on {model}: {err.code} {err.status}: {err.message}", file=sys.stderr)
        raise Failed(err) from None


def with_fallback(work: Callable[[str], T]) -> T:
    """Run `work(model)` on each model in turn until one finishes."""
    failures = []
    for model in MODELS:
        try:
            return work(model)
        except Failed as err:
            failures.append(err)
    if all(f.code == 429 for f in failures):
        raise HTTPException(503, "Gemini's free-tier limit is used up for now. Try again in a minute.")
    last = failures[-1]
    raise HTTPException(502, f"Couldn't reach Gemini ({last.code} {last.status}). Try again in a moment.")
