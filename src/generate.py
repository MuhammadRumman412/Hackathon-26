"""Uncalibrated RC screening model (whole house + a bedroom zone). SI internally; hourly kWh outputs."""

from pathlib import Path
from functools import lru_cache
import csv
import hashlib
import itertools
import json
import argparse
import tempfile
from functools import partial
import numpy as np
import pandas as pd
import pvlib

from src.costs import APPLIANCE_W, DEFAULTS, INVERTER_COP, PV_SIZES

ROOT = Path(__file__).resolve().parents[1]
CITIES = ["Islamabad", "Lahore", "Karachi"]
STATIONS = ("ISB", "LHR", "KHI")

AREA = 120.0
VOLUME = 360.0
WALLS = [36.0, 30.0, 36.0, 30.0]
AZ = [180, 90, 0, 270]
CAPACITY = 165000  # J/K per m² of floor
DESIGNS = list(
    itertools.product(range(0, 360, 45), (0.15, 0.25, 0.40), (0, 0.05), (0, 0.75))
)
# B2: two 15 m² bedrooms (a quarter of the house) cooled 10 pm-7 am; the rest of the house floats.
BEDROOM_SHARE = 0.25
PARTITION = 100.0  # W/K: about 40 m² of plastered brick partition plus two closed doors
# Rooftop solar: south-facing, 20° tilt; NOCT 45 °C, -0.4%/°C, 14% system and 4% inverter losses.
PV_TILT = 20
COLUMNS = ["station", "behaviour", "key", "heat", "cool", "other", "peak"]


@lru_cache(None)
def weather(city, directory, period="2009-2023"):
    path = directory / f"{city}_{period}.epw"
    manifest = json.loads((ROOT / "data/engine/weather.json").read_text())
    expected = next(row["sha256"] for row in manifest if row["city"] == city)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected weather file for {city}")
    df, meta = pvlib.iotools.read_epw(path, coerce_year=2023)
    # EPW timestamps label beginning of interval; irradiance geometry uses midpoint.
    mid = df.index + pd.Timedelta(minutes=30)
    sun = pvlib.solarposition.get_solarposition(
        mid, meta["latitude"], meta["longitude"], altitude=meta["altitude"]
    )
    sun.index = df.index
    return df, meta, sun


def gains(weather_data, d, occupants=4):
    df, _, sun = weather_data
    alt = np.radians(sun.apparent_elevation.to_numpy())
    az = sun.azimuth.to_numpy()
    solar = np.zeros(8760)
    luminous = np.zeros(8760)
    opaque = np.zeros(8760)
    uw = 1 / (0.17 + 0.2 / 0.72 + d["insulation"] / 0.035)
    ur = 1 / (0.14 + 0.15 / 1.4 + d["insulation"] / 0.035)
    for a, azi in zip(WALLS, AZ):
        azi = (azi + d["orientation"]) % 360
        poa = pvlib.irradiance.get_total_irradiance(
            90,
            azi,
            sun.apparent_zenith,
            sun.azimuth,
            df.dni,
            df.ghi,
            df.dhi,
            albedo=0.2,
        )
        direct = poa.poa_direct.to_numpy()
        diff = poa.poa_diffuse.to_numpy()
        cosaz = np.cos(np.radians(az - azi))
        h = d["wwr"] * 3 / 0.8
        fraction = np.clip(
            1
            - d["shade"]
            * np.maximum(np.tan(np.maximum(alt, 0)), 0)
            / np.maximum(cosaz, 0.001)
            / h,
            0,
            1,
        )
        fraction = np.where((alt > 0) & (cosaz > 0), fraction, 1)
        # Diffuse sky obstruction approximation. Not a full view-factor calculation.
        diffuse_factor = 1 - 0.25 * d["shade"] / (d["shade"] + h)
        incident = direct * fraction + diff * diffuse_factor
        solar += a * d["wwr"] * 0.7 * incident
        luminous += a * d["wwr"] * 0.75 * incident * 100 * 0.15 / AREA
        opaque += uw * a * (1 - d["wwr"]) * 0.6 / 20 * (direct + diff)
    opaque += ur * AREA * 0.6 / 20 * df.ghi.to_numpy()
    hour = df.index.hour.to_numpy()
    occ = np.where((hour < 8) | (hour >= 18), 1.0, 0.25)
    awake = ((hour >= 6) & (hour < 23)).astype(float)
    lightfraction = awake * np.clip(1 - luminous / 300, 0, 1)
    lights = 5 * AREA * lightfraction
    plugs = 3 * AREA * occ
    people = 75 * occupants * occ
    return dict(
        solar=solar,
        opaque=opaque,
        lights=lights,
        plugs=plugs,
        people=people,
        occ=occ,
        lightfraction=lightfraction,
        illuminance=luminous,
        uw=uw,
        ur=ur,
    )


def simulate(equilibrium, decay, h, enabled):
    """Thermostat 20-26 °C while enabled, free-floating otherwise, after a 14-day warm-up.

    Returns yearly heating and cooling (kWh), peak cooling (kW), hourly loads (kW, + heat, - cool)
    and hourly indoor temperatures (°C)."""
    temp = 23.0
    heat = cool = peak = 0.0
    loads = np.zeros(8760)
    temps = np.zeros(8760)
    for step in range(-336, 8760):
        i = step % 8760
        free = equilibrium[i] + (temp - equilibrium[i]) * decay
        temp = max(20.0, min(26.0, free)) if enabled[i] else free
        load = (temp - free) * h / (1 - decay) / 1000
        if step >= 0:
            heat += max(0.0, load)
            cool += max(0.0, -load)
            peak = max(peak, -load)
            loads[i] = load
            temps[i] = temp
    return heat, cool, peak, loads, temps


def house(weather_data, rotation, wwr, ins, shade):
    """One catalogue design: its key, gains, conductance (W/K), hourly decay and equilibrium (°C)."""
    outdoor = weather_data[0].temp_air.to_numpy()
    d = dict(orientation=rotation, wwr=wwr, insulation=ins, shade=shade)
    g = gains(weather_data, d)
    h = (
        g["uw"] * sum(WALLS) * (1 - wwr)
        + g["ur"] * AREA
        + 5.7 * sum(WALLS) * wwr
        + 1.2 * 1006 * VOLUME * 0.5 / 3600
    )
    decay = np.exp(-3600 * h / (AREA * CAPACITY))
    equilibrium = (
        outdoor + (g["solar"] + g["opaque"] + g["lights"] + g["plugs"] + g["people"]) / h
    )
    facing = ("S", "SW", "W", "NW", "N", "NE", "E", "SE")[rotation // 45]
    key = f"{facing}-{int(wwr * 100)}-{int(ins * 1000)}-{int(shade * 100)}"
    return key, g, h, decay, equilibrium


def schedules(hour):
    return {
        "B0": np.ones(8760, bool),
        "B1": (hour >= 18) | (hour < 8),
        "B3": (hour >= 18) & (hour < 24),
    }


def bedrooms(weather_data, g, h, decay, equilibrium, occupants=4):
    """B2: the bedroom quarter of the house, cooled at night, next to the free-floating rest."""
    outdoor = weather_data[0].temp_air.to_numpy()
    night = (weather_data[0].index.hour >= 22) | (weather_data[0].index.hour < 7)
    rest = simulate(equilibrium, decay, h, np.zeros(8760, bool))[4]
    h_b = BEDROOM_SHARE * h + PARTITION
    sleepers = 75 * occupants * night
    gains_b = BEDROOM_SHARE * (g["solar"] + g["opaque"] + g["lights"] + g["plugs"]) + sleepers
    eq_b = (BEDROOM_SHARE * h * outdoor + PARTITION * rest + gains_b) / h_b
    decay_b = np.exp(-3600 * h_b / (BEDROOM_SHARE * AREA * CAPACITY))
    return simulate(eq_b, decay_b, h_b, night)


def pv_per_kwp(weather_data):
    """Hourly AC output (kWh) of 1 kWp of rooftop panels."""
    df, _, sun = weather_data
    poa = (
        pvlib.irradiance.get_total_irradiance(
            PV_TILT, 180, sun.apparent_zenith, sun.azimuth, df.dni, df.ghi, df.dhi, albedo=0.2
        )
        .poa_global.fillna(0)
        .to_numpy()
    )
    cell = df.temp_air.to_numpy() + poa * 25 / 800
    return np.clip(poa / 1000 * (1 - 0.004 * (cell - 25)) * 0.86 * 0.96, 0, None)


def write_csv(output, header, rows):
    with tempfile.NamedTemporaryFile(
        mode="w", dir=output.parent, newline="", delete=False
    ) as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(header)
        writer.writerows(rows)
    Path(stream.name).chmod(0o644)
    Path(stream.name).replace(output)


def generate(load_weather, output, source, period):
    rows = []
    for city, station in zip(CITIES, STATIONS):
        weather_data = load_weather(city)
        hour = weather_data[0].index.hour.to_numpy()
        for design in DESIGNS:
            key, g, h, decay, equilibrium = house(weather_data, *design)
            for behaviour, enabled in schedules(hour).items():
                heat, cool, peak, _, _ = simulate(equilibrium, decay, h, enabled)
                rows.append(
                    [
                        station,
                        behaviour,
                        key,
                        round(heat, 4),
                        round(cool, 4),
                        round((g["lights"] + g["plugs"]).sum() / 1000, 4),
                        round(peak, 4),
                        source,
                        period,
                    ]
                )
    write_csv(output, COLUMNS + ["weather_source", "weather_period"], rows)


def generate_extras(load_weather, bedroom_output, solar_output, source, period):
    """B2 rows (same columns as annual.csv) and rooftop-solar self-use for every design and habit.

    Self-use = sum over the year's hours of min(house demand, panel output), for the current AC
    (COP from src/costs.py) and an inverter AC. Demand uses the habit's appliance timing
    (APPLIANCE_W: fridge, daytime use, evenings) in place of the plug load's hourly shape, with the
    same daily total, so the tables' `other` (lights and plugs) stays as it is."""
    bedroom_rows, solar_rows = [], []
    for city, station in zip(CITIES, STATIONS):
        weather_data = load_weather(city)
        hour = weather_data[0].index.hour.to_numpy()
        pv = pv_per_kwp(weather_data)
        appliances = {b: np.asarray(w)[hour] / 1000 for b, w in APPLIANCE_W.items()}
        for design in DESIGNS:
            key, g, h, decay, equilibrium = house(weather_data, *design)
            other = (g["lights"] + g["plugs"]) / 1000
            for use in appliances.values():
                # Same appliance units every day as the plug load: only their timing changes.
                assert np.allclose(
                    use.reshape(-1, 24).sum(1), g["plugs"].reshape(-1, 24).sum(1) / 1000
                )
            runs = {
                b: simulate(equilibrium, decay, h, enabled)
                for b, enabled in schedules(hour).items()
            }
            runs["B2"] = bedrooms(weather_data, g, h, decay, equilibrium)
            heat, cool, peak, _, _ = runs["B2"]
            bedroom_rows.append(
                [station, "B2", key, round(heat, 4), round(cool, 4), round(other.sum(), 4),
                 round(peak, 4), source, period]
            )
            for behaviour, (_, _, _, loads, _) in runs.items():
                heating, cooling = np.maximum(loads, 0), np.maximum(-loads, 0)
                electricity = g["lights"] / 1000 + appliances[behaviour]
                for ac, cop in (("keep", DEFAULTS["cop_cool"]), ("inverter", INVERTER_COP)):
                    demand = heating / 3 + cooling / cop + electricity
                    for kwp in PV_SIZES:
                        solar_rows.append(
                            [station, behaviour, key, ac, kwp, round(kwp * pv.sum(), 3),
                             round(np.minimum(demand, kwp * pv).sum(), 3), source, period]
                        )
    tail = ["weather_source", "weather_period"]
    write_csv(bedroom_output, COLUMNS + tail, bedroom_rows)
    write_csv(
        solar_output,
        ["station", "behaviour", "key", "ac", "kwp", "yield_kwh", "self_kwh"] + tail,
        solar_rows,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    origin = parser.add_mutually_exclusive_group(required=True)
    origin.add_argument("epw_directory", nargs="?", type=Path)
    origin.add_argument("--earth-engine-project")
    origin.add_argument(
        "--open-meteo",
        action="store_true",
        help="Write the B2 and rooftop-solar tables from ERA5 via Open-Meteo",
    )
    parser.add_argument("--year", type=int, default=2023)
    parser.add_argument("--output", type=Path, default=ROOT / "data/engine/annual.csv")
    args = parser.parse_args()
    if args.open_meteo:
        from src.open_meteo import SOURCE, open_meteo_weather

        generate_extras(
            open_meteo_weather(args.year),
            ROOT / "data/engine/bedrooms.csv",
            ROOT / "data/engine/solar.csv",
            SOURCE,
            str(args.year),
        )
    elif args.earth_engine_project:
        from src.earth_engine import COLLECTION, earth_engine_weather

        generate(
            earth_engine_weather(args.earth_engine_project, args.year),
            args.output,
            "Google Earth Engine / " + COLLECTION,
            str(args.year),
        )
    else:
        generate(
            partial(weather, directory=args.epw_directory),
            args.output,
            "Climate.OneBuilding TMYx",
            "2009-2023",
        )
