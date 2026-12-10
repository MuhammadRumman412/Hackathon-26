"""Illustrative hackathon assumptions in PKR. No supplier quotes or tariff verification."""

DEFAULTS = dict(
    tariff_pkr_per_kwh=60.0,
    cop_cool=3.0,
    tariff_escalation_pct=0.0,
    discount_rate_pct=0.0,
)
# Incremental construction allowances per m², relative to an uninsulated shell
# with 15% glazing. 132 m² gross wall area, 120 m² flat roof.
RATES = {"50 mm insulation": 1200, "Additional glazing": 6500, "Overhang": 3500}


def breakdown(options, mode):
    wwr = options["wwr"]
    costs = {}
    if options["roof"] != "uninsulated":
        costs["50 mm insulation"] = round(
            (120 + 132 * (1 - wwr)) * RATES["50 mm insulation"]
        )
    if mode == "new_build" and wwr > 0.15:
        costs["Additional glazing"] = round(
            132 * (wwr - 0.15) * RATES["Additional glazing"]
        )
    if options["overhang"] != "none":
        # Model uses continuous window bands along 80% of each facade.
        costs["Overhang"] = round(44 * 0.8 * 0.75 * RATES["Overhang"])
    return costs
