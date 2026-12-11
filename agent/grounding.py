"""Number checking: every number in a reply must come from a tool result or the conversation."""

import re

# Eastern Arabic-Indic (Urdu) and Arabic-Indic digits → ASCII.
_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_NUMBER = re.compile(
    r"(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|million|thousand|k\b|لاکھ|کروڑ|ہزار)?",
    re.IGNORECASE,
)
_SCALE = {
    "lakh": 1e5, "lakhs": 1e5, "lac": 1e5, "lacs": 1e5, "لاکھ": 1e5,
    "crore": 1e7, "crores": 1e7, "کروڑ": 1e7,
    "million": 1e6, "thousand": 1e3, "k": 1e3, "ہزار": 1e3,
}
# Counts, hours and months ("3 upgrades", "after 6 pm") need no source.
FREE_BELOW = 13


def numbers(text: str) -> list[float]:
    """Every number in `text`, with lakh/crore/thousand words applied."""
    found = []
    for digits, unit in _NUMBER.findall(text.translate(_DIGITS)):
        digits = digits.rstrip(",")
        if not digits:
            continue
        value = float(digits.replace(",", ""))
        found.append(value)
        if unit:
            found.append(value * _SCALE[unit.lower()])
    return found


def _grounded(value: float, allowed: list[float]) -> bool:
    # Replies may round ("about Rs 3.6 lakh" for 362,450), so allow 1.5% or half a unit.
    return any(abs(value - a) <= max(0.51, 0.015 * abs(a)) for a in allowed)


def ungrounded(reply: str, allowed: list[float]) -> list[float]:
    """Numbers in `reply` that no source supports ("5 lakh" is checked as 500000)."""
    bad = []
    for digits, unit in _NUMBER.findall(reply.translate(_DIGITS)):
        digits = digits.rstrip(",")
        if not digits:
            continue
        value = float(digits.replace(",", ""))
        if unit:
            value *= _SCALE[unit.lower()]
        elif value < FREE_BELOW:
            continue
        if not _grounded(value, allowed):
            bad.append(value)
    return bad
