"""Hourly ERA5-Land drivers for the single-zone model, in Pakistan local time."""

import calendar
from functools import cache

import numpy as np
import pandas as pd
import pvlib

COLLECTION = "ECMWF/ERA5_LAND/HOURLY"
TEMPERATURE = "temperature_2m"
RADIATION = "surface_solar_radiation_downwards_hourly"
HOUR = pd.Timedelta(hours=1)
SITES = {
    "Islamabad": (33.717, 73.100),
    "Lahore": (31.522, 74.404),
    "Karachi": (24.907, 67.161),
}


def hourly_index(year):
    # The existing thermal solver expects 365 days.
    if calendar.isleap(year):
        raise ValueError("Select a non-leap weather year")
    return pd.date_range(f"{year}-01-01", periods=8760, freq="h", tz="Asia/Karachi")


def weather_frame(rows, expected, city):
    frame = pd.DataFrame(rows, columns=["time", TEMPERATURE, RADIATION])
    frame.index = pd.to_datetime(frame.pop("time"), unit="ms", utc=True).dt.tz_convert(
        expected.tz
    )
    # Radiation is the energy in the hour ending at the ERA5 timestamp.
    frame.index -= HOUR
    frame = frame.sort_index()
    if (
        not frame.index.equals(expected)
        or not np.isfinite(frame.to_numpy(dtype=float)).all()
    ):
        raise ValueError(f"Incomplete or invalid hourly weather for {city}")
    temp = frame[TEMPERATURE] - 273.15
    ghi = (frame[RADIATION] / 3600).clip(lower=0)
    if (
        not temp.between(-60, 65).all()
        or not ghi.between(0, 1500).all()
        or ghi.max() == 0
    ):
        raise ValueError(f"Weather outside supported physical range for {city}")
    lat, lon = SITES[city]
    midpoint = expected + HOUR / 2
    sun = pvlib.solarposition.get_solarposition(midpoint, lat, lon)
    ghi.index = midpoint
    # Erbs decomposes hourly global irradiance into direct and diffuse components.
    components = pvlib.irradiance.erbs(ghi, sun.zenith, midpoint)
    drivers = pd.DataFrame(
        dict(
            temp_air=temp.to_numpy(),
            ghi=ghi.to_numpy(),
            dni=components.dni.to_numpy(),
            dhi=components.dhi.to_numpy(),
        ),
        index=expected,
    )
    sun.index = expected
    return drivers, {"latitude": lat, "longitude": lon}, sun


def earth_engine_weather(project, year):
    import ee
    import google.auth

    expected = hourly_index(year)
    credentials, _ = google.auth.default(
        scopes=["https://www.googleapis.com/auth/cloud-platform"]
    )
    ee.Initialize(credentials=credentials, project=project)
    collection = ee.ImageCollection(COLLECTION).select([TEMPERATURE, RADIATION])
    projection = collection.first().select(TEMPERATURE).projection()

    @cache
    def load(city):
        lat, lon = SITES[city]
        point = ee.Geometry.Point([lon, lat])
        rows = []
        for month in range(1, 13):
            times = expected[expected.month == month].tz_convert("UTC")
            start = (times[0] + HOUR).isoformat()
            end = (times[-1] + 2 * HOUR).isoformat()
            data = (
                collection.filterDate(start, end)
                .getRegion(point, crs=projection)
                .getInfo()
            )
            header, *values = data
            columns = [header.index(k) for k in ("time", TEMPERATURE, RADIATION)]
            rows.extend([[row[i] for i in columns] for row in values])
        return weather_frame(rows, expected, city)

    return load
