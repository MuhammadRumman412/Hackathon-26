// Climate facts per city for the passive house designs.
//
// Source: TMYx typical weather years 2009-2023 from climate.onebuilding.org (free), the same files listed in
// data/engine/weather.json:
//   ISB  PAK_IS_Islamabad.City.415770_TMYx.2009-2023.epw          (33.717 N, 73.100 E)
//   LHR  PAK_PB_Lahore-Iqbal.Intl.AP.416410_TMYx.2009-2023.epw    (31.522 N, 74.404 E)
//   KHI  PAK_SD_Karachi-Jinnah.Intl.AP.417800_TMYx.2009-2023.epw  (24.907 N, 67.161 E)
// Method (8760 hourly rows, local standard time UTC+5):
//   - daily max / min / mean from hourly dry-bulb; the hottest month is the one with the highest mean
//     temperature (June in all three cities), the coldest month the one with the lowest mean daily minimum;
//   - swing = mean of (daily max - daily min) in the hottest month; humidity = mean hourly RH in that month;
//   - summer evening wind: May-August, 17:00-24:00, hours with speed > 0.5 m/s, binned to 8 compass
//     sectors; the most common sector and the mean speed of the hours in it;
//   - cooling degree-days base 24 °C and heating degree-days base 18 °C from daily mean temperatures.
// Noon sun heights come from the same solar maths the 3D viewer uses (sun.ts).
import type { StationKey } from "../../api/types";
import { DAY_OF_YEAR, solarPosition, type Season } from "../house3d/sun";
import type { ClimateFacts } from "./types";

const DEG = Math.PI / 180;

/** Sun height at solar noon on the design day, degrees, rounded to 0.1. */
function noonSun(lat: number, season: Season): number {
  return Math.round((solarPosition(lat, DAY_OF_YEAR[season], 12).altitude / DEG) * 10) / 10;
}

const SOURCE = "TMYx 2009-2023 typical year, climate.onebuilding.org";

export const CLIMATE: Record<StationKey, ClimateFacts> = {
  ISB: {
    label: "Hot summers, cold winters",
    latitude: 33.717,
    noonSunJune: noonSun(33.717, "june"),
    noonSunDecember: noonSun(33.717, "december"),
    hottestMonthMeanMaxC: 36.1,
    coldestMonthMeanMinC: 5.7, // January
    summerDailySwingC: 11.9,
    summerHumidityPct: 48,
    summerWindFrom: 45, // NE
    summerWindSpeedMs: 1.8,
    coolingDegreeDays: 664,
    heatingDegreeDays: 748,
    source: `${SOURCE} (Islamabad City 415770)`,
  },
  LHR: {
    label: "Very hot, dry summers; cool winters",
    latitude: 31.522,
    noonSunJune: noonSun(31.522, "june"),
    noonSunDecember: noonSun(31.522, "december"),
    hottestMonthMeanMaxC: 39.9,
    coldestMonthMeanMinC: 7.4, // December
    summerDailySwingC: 12.3,
    summerHumidityPct: 42,
    summerWindFrom: 135, // SE
    summerWindSpeedMs: 2.9,
    coolingDegreeDays: 1350,
    heatingDegreeDays: 424,
    source: `${SOURCE} (Lahore Allama Iqbal Intl 416410)`,
  },
  KHI: {
    label: "Hot and humid, mild winters",
    latitude: 24.907,
    noonSunJune: noonSun(24.907, "june"),
    noonSunDecember: noonSun(24.907, "december"),
    hottestMonthMeanMaxC: 34.9, // June (May has the higher daily max, 35.4 °C, but June is hotter on average)
    coldestMonthMeanMinC: 13.1, // January
    summerDailySwingC: 5.7,
    summerHumidityPct: 71,
    summerWindFrom: 225, // SW sea breeze
    summerWindSpeedMs: 5.2,
    coolingDegreeDays: 1463,
    heatingDegreeDays: 10,
    source: `${SOURCE} (Karachi Jinnah Intl 417800)`,
  },
};

/** Share of summer-evening (non-calm) hours whose wind comes from `summerWindFrom`'s 45° sector. */
export const SUMMER_WIND_SHARE: Record<StationKey, number> = { ISB: 0.29, LHR: 0.25, KHI: 0.64 };
