// Shared shape of a passive solar house design: produced per city by designs.ts, drawn by PassiveScene.
// Plan coordinates are metres on the ground with x = east and y = north; the house centre is (0, 0).
// The 3D scene maps plan (x, y) to three.js (x, -z), with y up.
import type { StationKey } from "../../api/types";

export type Pt = [number, number];

/** Cities with a passive house design: the planner's three, plus two the design page alone covers. */
export type DesignCity = StationKey | "QTA" | "MUX";

export type RoomKind =
  | "living" // lounge / drawing room
  | "bedroom"
  | "kitchen"
  | "dining"
  | "bath"
  | "stairs"
  | "store"
  | "hall"
  | "sunspace" // glazed winter sun room
  | "verandah" // roofed, open-sided outdoor room
  | "courtyard"; // open to the sky

export interface Room {
  name: string;
  kind: RoomKind;
  /** Floor outline, counter-clockwise, plan metres. */
  poly: Pt[];
  /** One short line shown on hover/in the list: why this room sits here. */
  why: string;
}

export type OpeningKind =
  | "window"
  | "door"
  | "jaali" // perforated screen, light + air, little sun
  | "clerestory" // high window for hot air out / daylight
  | "vent"; // low inlet for cross ventilation

export interface Opening {
  kind: OpeningKind;
  /** Distance in metres from the wall's start point `a` to the opening's centre. */
  at: number;
  width: number;
  /** Bottom and top of the opening above the floor, metres. */
  sill: number;
  head: number;
}

export interface Wall {
  a: Pt;
  b: Pt;
  height: number;
  /** Metres; thick masonry (0.35+) reads as thermal mass. */
  thickness: number;
  exterior: boolean;
  /** Outer face colour hint. */
  finish?: "plaster" | "lime-white" | "brick" | "stone";
  openings: Opening[];
}

export type ShadeKind =
  | "overhang" // horizontal slab above windows
  | "fin" // vertical fin beside windows (east/west)
  | "louvres" // horizontal slats
  | "pergola" // open beams, vines in summer
  | "chajja"; // traditional sloped sunshade

export interface Shade {
  kind: ShadeKind;
  /** Wall line the shade is attached to (same direction as the wall: outward side = right of a→b when walking a→b counter-clockwise). */
  a: Pt;
  b: Pt;
  /** Height of the shade's underside above the floor, metres. */
  height: number;
  /** How far it sticks out from the wall, metres (fins: how far they stand out). */
  depth: number;
}

export type RoofKind =
  | "flat-insulated" // insulated RCC slab
  | "cool-white" // reflective white coating
  | "green" // planted
  | "vault"; // brick vault / dome (hot-dry tradition)

export interface Roof {
  kind: RoofKind;
  poly: Pt[];
  /** Top of the roof above ground, metres. */
  height: number;
  /** Extra eave beyond the wall line all round, metres. */
  eave?: number;
}

export type FeatureKind =
  | "windcatcher" // mangh / badgir tower, mouth faces `facing`
  | "solar-chimney" // dark tower that pulls hot air up
  | "tree" // deciduous shade tree (bare in winter)
  | "palm"
  | "water" // pool / fountain for evaporative cooling
  | "trellis-vines"
  | "thermal-mass-floor" // dark stone floor that stores winter sun
  | "solar-panels";

export interface Feature {
  kind: FeatureKind;
  at: Pt;
  /** Footprint size (width, depth) in metres where it matters. */
  size?: [number, number];
  height?: number;
  /** Compass bearing in degrees the feature faces (wind catcher mouth, panels). */
  facing?: number;
  label?: string;
}

/** A path the air takes through the house, drawn as animated arrows. */
export interface Airflow {
  label: string;
  /** Plan points; z is height above ground in metres. */
  path: [number, number, number][];
  season: "summer" | "winter" | "all";
  time: "day" | "night" | "all";
}

export interface Reason {
  /** Short heading, e.g. "Overhang 0.9 m on the south windows". */
  title: string;
  /** One or two plain sentences with the numbers that justify it. */
  text: string;
  /** Which part of the drawing it explains, for highlighting. */
  part: "orientation" | "plan" | "windows" | "shading" | "mass" | "roof" | "ventilation" | "landscape";
}

export interface ClimateFacts {
  /** e.g. "Hot summers, cold winters". */
  label: string;
  latitude: number;
  /** Sun height at noon on 21 June and 21 December, degrees. */
  noonSunJune: number;
  noonSunDecember: number;
  /** From the TMYx weather year. */
  hottestMonthMeanMaxC: number;
  coldestMonthMeanMinC: number;
  /** Mean daily swing (max - min) in the hottest month, °C: big swing = night flushing works. */
  summerDailySwingC: number;
  /** Mean relative humidity in the hottest month, %. */
  summerHumidityPct: number;
  /** Most common wind direction on summer evenings, compass bearing the wind comes FROM. */
  summerWindFrom: number;
  summerWindSpeedMs: number;
  coolingDegreeDays: number; // base 24 °C
  heatingDegreeDays: number; // base 18 °C
  source: string;
}

export interface PassiveDesign {
  city: DesignCity;
  /** e.g. "Courtyard house" */
  name: string;
  /** One sentence: the idea of this design. */
  idea: string;
  climate: ClimateFacts;
  /** Bearing in degrees the main glazed / living side faces. */
  mainFacing: number;
  /** Approximate covered area, m². */
  area: number;
  walls: Wall[];
  rooms: Room[];
  shades: Shade[];
  roofs: Roof[];
  features: Feature[];
  airflow: Airflow[];
  reasons: Reason[];
}
