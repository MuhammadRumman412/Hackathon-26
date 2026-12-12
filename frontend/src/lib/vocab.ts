// Fixed vocabulary from contracts/API_V2.md. Display text only; no results here.
import type { BehaviourKey, Facing, StationKey } from "../api/types";

export const STATIONS: { key: StationKey; city: string; climate: string; lat: number; lon: number }[] = [
  { key: "ISB", city: "Islamabad", climate: "Hot summers, cold winters", lat: 33.717, lon: 73.1 },
  { key: "LHR", city: "Lahore", climate: "Very hot, dry summers", lat: 31.522, lon: 74.404 },
  { key: "KHI", city: "Karachi", climate: "Hot and humid all year", lat: 24.907, lon: 67.161 },
];

/**
 * How families use the AC. `hours` are the conditioned hours of the day, as [start, end) pairs,
 * matching the schedules in contracts/BACKEND.md.
 */
export const BEHAVIOURS: { key: BehaviourKey; title: string; detail: string; hours: [number, number][] }[] = [
  { key: "B0", title: "All day, whole house", detail: "AC or heater runs day and night in every room.", hours: [[0, 24]] },
  {
    key: "B1",
    title: "Evenings and nights, whole house",
    detail: "The whole house is cooled from 6 pm until 8 am.",
    hours: [[0, 8], [18, 24]],
  },
  {
    key: "B2",
    title: "Only bedrooms at night",
    detail: "Fans by day; AC in the bedrooms while the family sleeps.",
    hours: [[0, 7], [22, 24]],
  },
  {
    key: "B3",
    title: "Evenings only, whole house",
    detail: "Everyone is out by day; the house is cooled from 6 pm to midnight.",
    hours: [[18, 24]],
  },
];

export const FACINGS: { key: Facing; name: string }[] = [
  { key: "N", name: "North" },
  { key: "NE", name: "North-east" },
  { key: "E", name: "East" },
  { key: "SE", name: "South-east" },
  { key: "S", name: "South" },
  { key: "SW", name: "South-west" },
  { key: "W", name: "West" },
  { key: "NW", name: "North-west" },
];

// Window size → window-to-wall ratio (contracts/API_V2.md).
export const WINDOW_SIZES = [
  { key: "small", name: "Small windows", share: "15% of the wall", wwr: 0.15 },
  { key: "medium", name: "Medium windows", share: "25% of the wall", wwr: 0.25 },
  { key: "large", name: "Large windows", share: "40% of the wall", wwr: 0.4 },
] as const;
export type WindowSize = (typeof WINDOW_SIZES)[number]["key"];

export const station = (key: StationKey) => STATIONS.find((s) => s.key === key) ?? STATIONS[1];
export const cityName = (key: StationKey) => station(key).city;
export const behaviourTitle = (key: BehaviourKey) => BEHAVIOURS.find((b) => b.key === key)?.title ?? key;
export const facingName = (key: Facing | null) =>
  key === null ? "Let Climate Plot choose" : (FACINGS.find((f) => f.key === key)?.name ?? key);
export const windowSize = (wwr: number) => WINDOW_SIZES.find((w) => Math.abs(w.wwr - wwr) < 0.001);

/** "Google Earth Engine / ECMWF/ERA5_LAND/HOURLY" + "2023" → "Google Earth Engine (ERA5-Land hourly), 2023". */
export const weatherLabel = (w: { source: string; period: string }) =>
  `${w.source.replace(/\s*\/\s*ECMWF\/ERA5_LAND\/HOURLY/, " (ERA5-Land hourly)")}, ${w.period}`;
