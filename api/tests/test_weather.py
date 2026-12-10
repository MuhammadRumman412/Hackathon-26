import pytest

pd = pytest.importorskip("pandas")
pytest.importorskip("pvlib")
from src.earth_engine import HOUR, hourly_index, weather_frame


def test_hour_ending_solar_and_pakistan_time():
    index = hourly_index(2023)[:24]
    rows = [
        [int((t + HOUR).timestamp()) * 1000, 300.0, 1800000 if t.hour == 12 else 0]
        for t in index
    ]
    drivers, _, sun = weather_frame(rows[::-1], index, "Lahore")
    noon = drivers.iloc[12]
    assert noon.temp_air == pytest.approx(26.85)
    assert noon.ghi == 500 and noon.dni > 0 and noon.dhi > 0
    assert drivers.index.equals(index) and sun.index.equals(index)
    for bad_rows in (rows[:-1], rows + [rows[0]], [[rows[0][0], None, 0]] + rows[1:]):
        with pytest.raises(ValueError):
            weather_frame(bad_rows, index, "Lahore")


def test_year_boundary_and_leap_year():
    index = hourly_index(2023)
    assert len(index) == 8760
    assert str((index[-1] + HOUR).tz_convert("UTC")) == "2023-12-31 19:00:00+00:00"
    with pytest.raises(ValueError):
        hourly_index(2024)
