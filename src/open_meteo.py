"""The same ERA5-Land hourly drivers as src/earth_engine.py, fetched from Open-Meteo's free archive.

Used for the bedroom (B2) and rooftop-solar tables when no Earth Engine login is at hand. Temperature
is ERA5-Land; Open-Meteo has no ERA5-Land radiation, so solar radiation is ERA5 (the reanalysis that
ERA5-Land's own radiation is interpolated from). Rebuilding B0/B1/B3 from these drivers matches the
Earth Engine table within about 1% (median) on cooling.
"""

import json
from functools import cache
from urllib.request import urlopen

import pandas as pd

from src.earth_engine import HOUR, SITES, hourly_index, weather_frame

SOURCE = "Open-Meteo / ERA5-Land temperature + ERA5 radiation"
URL = (
    "https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}"
    "&start_date={start}&end_date={end}&hourly={field}&models={model}&timezone=GMT"
)


def _series(lat, lon, year, field, model):
    url = URL.format(
        lat=lat, lon=lon, start=f"{year - 1}-12-31", end=f"{year + 1}-01-01", field=field, model=model
    )
    with urlopen(url, timeout=120) as response:
        hourly = json.load(response)["hourly"]
    times = pd.to_datetime(hourly["time"]).tz_localize("UTC")
    return dict(zip(times, hourly[field]))


def open_meteo_weather(year):
    expected = hourly_index(year)

    @cache
    def load(city):
        lat, lon = SITES[city]
        temp = _series(lat, lon, year, "temperature_2m", "era5_land")
        radiation = _series(lat, lon, year, "shortwave_radiation", "era5")
        rows = []
        for stamp in expected:
            # Same convention as Earth Engine rows: the hour ending at `end`.
            end = (stamp + HOUR).tz_convert("UTC")
            t, r = temp.get(end), radiation.get(end)
            rows.append(
                [
                    int(end.timestamp() * 1000),
                    None if t is None else t + 273.15,
                    None if r is None else r * 3600,
                ]
            )
        return weather_frame(rows, expected, city)

    return load
