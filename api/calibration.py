"""Calibration in percentage points, using matched designs and same-orientation references."""

from collections import defaultdict
from collections.abc import Iterable
from math import floor, isfinite


def saving_pct(design_kwh: float, reference_kwh: float) -> float:
    if not isfinite(reference_kwh) or reference_kwh <= 0:
        raise ValueError("Reference energy must be positive and finite")
    if not isfinite(design_kwh) or design_kwh < 0:
        raise ValueError("Design energy must be nonnegative and finite")
    return 100 * (1 - design_kwh / reference_kwh)


def quantiles(samples: list[float]) -> dict[str, float]:
    ordered = sorted(samples)
    result = {}
    for percentile in (10, 50, 90):
        index = (len(ordered) - 1) * percentile / 100
        lo = floor(index)
        hi = min(lo + 1, len(ordered) - 1)
        result[f"p{percentile}"] = ordered[lo] + (ordered[hi] - ordered[lo]) * (index - lo)
    return result


def calibrate(pairs: Iterable[tuple[str, str, float, float]]) -> dict:
    """Each row contains behaviour, station, simplified saving and benchmark saving."""
    stations = defaultdict(lambda: defaultdict(list))
    pooled = defaultdict(list)
    for behaviour, station, simplified, benchmark in pairs:
        delta = benchmark - simplified
        if not isfinite(delta):
            raise ValueError("Non-finite paired saving difference")
        stations[behaviour][station].append(delta)
        pooled[behaviour].append(delta)
    return {
        behaviour: {
            "stations": {station: quantiles(values) for station, values in groups.items()},
            "pooled": quantiles(pooled[behaviour]),
        }
        for behaviour, groups in stations.items()
    }


def card_uncertainty(calibration, behaviour, station, simplified, benchmark):
    confidence = "high" if benchmark is not None else "medium"
    if behaviour == "B2":
        confidence = "lower"
    group = calibration.get(behaviour)
    interval = None
    if group:
        q = group["stations"].get(station, group["pooled"])
        if benchmark is None:
            estimates = {key: simplified + offset for key, offset in q.items()}
        else:
            # Total width is half the calibration width, symmetric about the benchmark.
            radius = (q["p90"] - q["p10"]) / 4
            estimates = {"p10": benchmark - radius, "p50": benchmark, "p90": benchmark + radius}
        interval = {key: round(max(-100, min(100, value)), 1) for key, value in estimates.items()}
    return {"confidence": confidence, "saving_range_pct_SIMULATED": interval}
