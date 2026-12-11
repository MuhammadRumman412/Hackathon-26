// Fixed vocabulary from contracts/API_V2.md. Display text only; no numbers here.
import type { BehaviourKey, Facing, StationKey } from "../api/types";

export const STATIONS: { key: StationKey; city: string; climate: string }[] = [
  { key: "ISB", city: "Islamabad", climate: "Hot summers, cold winters" },
  { key: "LHR", city: "Lahore", climate: "Very hot, dry summers" },
  { key: "KHI", city: "Karachi", climate: "Hot and humid all year" },
];

export const BEHAVIOURS: { key: BehaviourKey; title: string; detail: string }[] = [
  { key: "B0", title: "All day, whole house", detail: "AC or heater runs most of the day in every room." },
  { key: "B1", title: "Evenings and nights, whole house", detail: "The whole house is cooled once the day's heat sets in." },
  { key: "B2", title: "Only bedrooms at night", detail: "Fans by day; AC in the bedrooms while the family sleeps." },
  { key: "B3", title: "Both working, AC after 6 pm", detail: "The house is empty in the day and cooled once people are home." },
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

// Retrofit window size → current window-to-wall ratio (contracts/API_V2.md).
export const WINDOW_SIZES = [
  { key: "small", name: "Small windows", wwr: 0.15 },
  { key: "medium", name: "Medium windows", wwr: 0.25 },
  { key: "large", name: "Large windows", wwr: 0.4 },
] as const;
export type WindowSize = (typeof WINDOW_SIZES)[number]["key"];

export const cityName = (key: StationKey) => STATIONS.find((s) => s.key === key)?.city ?? key;
export const behaviourTitle = (key: BehaviourKey) => BEHAVIOURS.find((b) => b.key === key)?.title ?? key;
export const facingName = (key: Facing | null) =>
  key === null ? "Let Climate Plot choose" : (FACINGS.find((f) => f.key === key)?.name ?? key);
