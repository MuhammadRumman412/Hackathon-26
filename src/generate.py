"""Uncalibrated single-zone RC screening model. SI internally; hourly kWh outputs."""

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

ROOT = Path(__file__).resolve().parents[1]
CITIES = ["Islamabad", "Lahore", "Karachi"]

AREA = 120.0
VOLUME = 360.0
WALLS = [36.0, 30.0, 36.0, 30.0]
AZ = [180, 90, 0, 270]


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


def generate(load_weather, output, source, period):
    rows = []
    for city, station in zip(CITIES, ("ISB", "LHR", "KHI")):
        weather_data = load_weather(city)
        df, _, _ = weather_data
        hour = df.index.hour.to_numpy()
        outdoor = df.temp_air.to_numpy()
        schedules = {
            "B0": np.ones(8760, bool),
            "B1": (hour >= 18) | (hour < 8),
            "B3": (hour >= 18) & (hour < 24),
        }
        for rotation, wwr, ins, shade in itertools.product(
            range(0, 360, 45), (0.15, 0.25, 0.40), (0, 0.05), (0, 0.75)
        ):
            d = dict(orientation=rotation, wwr=wwr, insulation=ins, shade=shade)
            g = gains(weather_data, d)
            h = (
                g["uw"] * sum(WALLS) * (1 - wwr)
                + g["ur"] * AREA
                + 5.7 * sum(WALLS) * wwr
                + 1.2 * 1006 * VOLUME * 0.5 / 3600
            )
            decay = np.exp(-3600 * h / (AREA * 165000))
            equilibrium = (
                outdoor
                + (g["solar"] + g["opaque"] + g["lights"] + g["plugs"] + g["people"])
                / h
            )
            facing = ("S", "SW", "W", "NW", "N", "NE", "E", "SE")[rotation // 45]
            key = f"{facing}-{int(wwr * 100)}-{int(ins * 1000)}-{int(shade * 100)}"
            for behaviour, enabled in schedules.items():
                temp = 23.0
                heat = cool = peak = 0.0
                for step in range(-336, 8760):
                    i = step % 8760
                    free = equilibrium[i] + (temp - equilibrium[i]) * decay
                    temp = max(20.0, min(26.0, free)) if enabled[i] else free
                    load = (temp - free) * h / (1 - decay) / 1000
                    if step >= 0:
                        heat += max(0.0, load)
                        cool += max(0.0, -load)
                        peak = max(peak, -load)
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
    with tempfile.NamedTemporaryFile(
        mode="w", dir=output.parent, newline="", delete=False
    ) as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(
            [
                "station",
                "behaviour",
                "key",
                "heat",
                "cool",
                "other",
                "peak",
                "weather_source",
                "weather_period",
            ]
        )
        writer.writerows(rows)
    Path(stream.name).chmod(0o644)
    Path(stream.name).replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    origin = parser.add_mutually_exclusive_group(required=True)
    origin.add_argument("epw_directory", nargs="?", type=Path)
    origin.add_argument("--earth-engine-project")
    parser.add_argument("--year", type=int, default=2023)
    parser.add_argument("--output", type=Path, default=ROOT / "data/engine/annual.csv")
    args = parser.parse_args()
    if args.earth_engine_project:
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
