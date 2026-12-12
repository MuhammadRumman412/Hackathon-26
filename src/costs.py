"""Illustrative hackathon assumptions in PKR. No supplier quotes or tariff verification."""

DEFAULTS = dict(
    tariff_pkr_per_kwh=60.0,
    cop_cool=3.0,
    tariff_escalation_pct=0.0,
    discount_rate_pct=0.0,
    # Net billing for new solar since 9 Feb 2026 (NEPRA Prosumer Regulations 2026): exports earn the
    # national average purchase price, Rs 8.13 a unit when notified. Not every connection qualifies.
    buyback_pkr_per_kwh=8.13,
)
# Inverter AC: seasonal cooling efficiency against the current (fixed-speed) AC's `cop_cool`.
# Heating stays on the current figure, so heating savings are left out.
INVERTER_COP = 4.5
# 1.5-ton split units needed: whole house = 3, bedrooms only (B2) = 2.
AC_UNITS = {"B0": 3, "B1": 3, "B2": 2, "B3": 3}
# Existing house: buy and fit a 1.5-ton DC inverter unit (shop prices Rs 1.2-1.9 lakh, Dec 2026).
# New house: the ACs are bought anyway, so only the extra over a fixed-speed unit counts.
AC_UNIT_PRICE = {"retrofit": 175_000, "new_build": 40_000}
# Rooftop solar, on-grid, installed, no battery (about Rs 0.8-1.0 lakh per kW, Nov 2026).
PV_SIZES = (3, 5, 8)
PV_PRICE_PER_KWP = 100_000
# When the appliances run, by hour of day (W), for rooftop-solar self-use only. Same daily use as
# the thermal model's plug load (3 W/m² x 120 m², a quarter of it 08:00-18:00: 360 W x 14 h + 90 W
# x 10 h = 5,940 Wh), so bills are unchanged; only the timing moves. Lights keep their own model.
# - Fridge, always on: 118 W, NEECA's figure for a non-inverter refrigerator (1,036 kWh a year; 91%
#   of fridges made in Pakistan). NEEC Action Plan 2023-2030, NEECA:
#   https://neeca.pk/neecagov/neecafiles/NEEC-Action-Plan-2023-2030.pdf
# - Someone at home 08:00-18:00: 150 W, about one ceiling fan (same plan: about 120 W for a standard
#   fan) plus a TV, chargers and the water pump averaged over the year. An assumption. Left out for
#   B3, where both adults are out at work.
# - The rest of the day's use: evenings 18:00-23:00, and for B3 also 06:00-08:00 before work.
#   23:00-08:00 is the fridge alone otherwise.
PLUG_WH_PER_DAY = 360 * 14 + 90 * 10
FRIDGE_W = 118
AT_HOME_W = 150


def _appliances(at_home, busy_hours):
    watts = [FRIDGE_W + (AT_HOME_W if at_home and 8 <= h < 18 else 0) for h in range(24)]
    rest = (PLUG_WH_PER_DAY - sum(watts)) / len(busy_hours)
    return tuple(w + (rest if h in busy_hours else 0) for h, w in enumerate(watts))


_EVENING = range(18, 23)
APPLIANCE_W = {
    "B0": _appliances(True, _EVENING),
    "B1": _appliances(True, _EVENING),
    "B2": _appliances(True, _EVENING),
    "B3": _appliances(False, (6, 7, *_EVENING)),
}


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
