"""POST /api/agent/read-bill: Gemini reads a photo of a Pakistani electricity bill.

Gemini only copies what is printed. The rate per unit and the yearly total are worked out here,
and the website asks the family to confirm the numbers before using them.
"""

import base64
import binascii
import json
from typing import Literal

from fastapi import APIRouter, HTTPException
from google.genai import types
from pydantic import BaseModel, Field

from agent import gemini

router = APIRouter()

MAX_BYTES = 4_000_000
# An average rate (all taxes in) outside this band means a number was misread.
PLAUSIBLE_RATE = (15, 150)
# Copying printed numbers needs no reasoning: Flash-Lite with minimal thinking read the sample bill
# exactly in about 2.5 s, against 15 s for gemini-3.6-flash and 20-30 s for gemini-3.8-flash with low
# thinking. Flash-Lite is often briefly busy (503 in about 2 s), so it gets three tries, then the
# faster Flash, then the usual order.
FAST = "gemini-3.5-flash-lite"
BILL_MODELS = [FAST, FAST, FAST, *dict.fromkeys(["gemini-3.6-flash", *(m for m in gemini.MODELS if m != FAST)])]

PROMPT = """This should be a photo of a Pakistani electricity bill (LESCO, IESCO, K-Electric, MEPCO,
FESCO, GEPCO, PESCO, HESCO, SEPCO, QESCO, TESCO or similar).
Copy numbers exactly as printed. Use null for anything you can't read clearly. Never estimate.
- company: the electricity company's short name, e.g. LESCO.
- bill_month: the billing month as YYYY-MM.
- units_kwh: units consumed in this billing month (the "units consumed" figure), not a meter reading.
- amount_due_pkr: the amount payable within the due date for this month, taxes included; not the
  late-payment amount.
- history: the monthly history table printed on the bill: month (YYYY-MM), units, bill amount.
- If this isn't an electricity bill, set is_electricity_bill to false and say what it is in problem.
- If the photo is too blurry or cut off to read the numbers, say so in problem."""

_NUMBER = {"type": ["number", "null"]}
_TEXT = {"type": ["string", "null"]}
SCHEMA = {
    "type": "object",
    "properties": {
        "is_electricity_bill": {"type": "boolean"},
        "company": _TEXT,
        "bill_month": _TEXT,
        "units_kwh": _NUMBER,
        "amount_due_pkr": _NUMBER,
        "history": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"month": _TEXT, "units_kwh": _NUMBER, "bill_pkr": _NUMBER},
                "required": ["month", "units_kwh", "bill_pkr"],
            },
        },
        "problem": _TEXT,
    },
    "required": ["is_electricity_bill", "company", "bill_month", "units_kwh", "amount_due_pkr", "history", "problem"],
}


class BillRequest(BaseModel):
    # Generous cap on the text itself; the decoded size check below gives the clear message.
    image_base64: str = Field(min_length=1, max_length=MAX_BYTES * 2)
    mime_type: Literal["image/jpeg", "image/png", "image/webp"]


def _within(value, low, high):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and low < value < high else None


def _text(value):
    return value.strip() if isinstance(value, str) and value.strip() else None


def check(read: dict) -> dict:
    """Keep only sensible readings and work out the numbers the planner uses."""
    units = _within(read.get("units_kwh"), 0, 100_000)
    amount = _within(read.get("amount_due_pkr"), 0, 10_000_000)
    history = [
        dict(month=_text(row.get("month")), units_kwh=u, bill_pkr=_within(row.get("bill_pkr"), 0, 10_000_000))
        for row in read.get("history") or []
        if isinstance(row, dict) and (u := _within(row.get("units_kwh"), 0, 100_000)) is not None
    ][:12]
    rate = round(amount / units, 1) if units and amount else None
    return dict(
        is_electricity_bill=read.get("is_electricity_bill") is True,
        company=_text(read.get("company")),
        bill_month=_text(read.get("bill_month")),
        units_kwh=units,
        amount_due_pkr=amount,
        rate_pkr_per_kwh=rate,
        rate_plausible=rate is not None and PLAUSIBLE_RATE[0] <= rate <= PLAUSIBLE_RATE[1],
        history=history,
        yearly_units_kwh=round(sum(r["units_kwh"] for r in history)) if len(history) == 12 else None,
        problem=_text(read.get("problem")),
    )


@router.post("/read-bill")
def read_bill(req: BillRequest):
    try:
        data = base64.b64decode(req.image_base64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "The photo didn't arrive intact. Try choosing it again.") from None
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The photo is too large. Use one under 4 MB.")
    client = gemini.client()
    parts = [types.Part.from_bytes(data=data, mime_type=req.mime_type), types.Part(text=PROMPT)]

    def read(model):
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_json_schema=SCHEMA,
            thinking_config=gemini.thinking(model, types.ThinkingLevel.MINIMAL if model == FAST else types.ThinkingLevel.LOW),
            temperature=0,
        )
        response = gemini.generate(client, model, [types.Content(role="user", parts=parts)], config)
        try:
            read = json.loads(response.text or "")
        except ValueError:
            raise HTTPException(502, "Gemini's reading of the bill came back garbled. Try the photo again.") from None
        if not isinstance(read, dict):
            raise HTTPException(502, "Gemini's reading of the bill came back garbled. Try the photo again.")
        return check(read) | dict(model=model)

    return gemini.with_fallback(read, BILL_MODELS)
