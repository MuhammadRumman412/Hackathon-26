// Where the rooms go, from the sun's path over the house on 21 June (the hottest stretch of the year).
// Design rules, not simulation: the energy numbers still come from the whole-house model.
import { solarPosition } from "./sun";

/** A side of the house in the model's own frame: the front faces +Z, the right side +X. */
export type Side = "front" | "back" | "left" | "right";
export type RoomKind = "buffer" | "bedroom" | "living" | "kitchen" | "hall";

export interface Room {
  name: string;
  kind: RoomKind;
  side: Side | null;
  /** Floor rectangle in metres, model frame (x across the front, z towards the front). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Reason {
  kind: Exclude<RoomKind, "hall">;
  /** Compass bearing in degrees the side faces. */
  bearing: number;
  text: string;
}

export interface Layout {
  rooms: Room[];
  reasons: Reason[];
  /** Bearing (degrees) each side faces, for lighting rooms by the live sun. */
  bearings: Record<Side, number>;
}

// The 12 m x 10 m reference house: a 3 m band along each short side, a 4 m band along each long
// side between them, and a 2 m hall in the middle.
const HALF_W = 6;
const HALF_D = 5;
const ZONES: Record<Side, Pick<Room, "x0" | "x1" | "z0" | "z1">> = {
  left: { x0: -HALF_W, x1: -3, z0: -HALF_D, z1: HALF_D },
  right: { x0: 3, x1: HALF_W, z0: -HALF_D, z1: HALF_D },
  front: { x0: -3, x1: 3, z0: 1, z1: HALF_D },
  back: { x0: -3, x1: 3, z0: -HALF_D, z1: -1 },
};
const HALL = { x0: -3, x1: 3, z0: -1, z1: 1 };

const NAMES: Record<Exclude<RoomKind, "hall">, string[]> = {
  buffer: ["Stairs", "Bath and store"],
  bedroom: ["Bedroom", "Bedroom"],
  living: ["Lounge"],
  kitchen: ["Kitchen", "Dining"],
};

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const normal = (bearing: number) => ((bearing % 360) + 360) % 360;
const direction = (bearing: number) => COMPASS[Math.round(bearing / 45) % 8];

const DEG = Math.PI / 180;
const JUNE_21 = 172;

/** Direct sun on a wall facing `bearing`, summed over the morning and the afternoon of 21 June. */
function exposure(lat: number, bearing: number) {
  let morning = 0;
  let afternoon = 0;
  for (let hour = 5; hour <= 19; hour += 0.25) {
    const sun = solarPosition(lat, JUNE_21, hour);
    if (sun.altitude <= 0) continue;
    // Beam on a vertical wall: cos(altitude) x cos(angle between the sun and the wall's facing).
    const beam = Math.cos(sun.altitude) * Math.max(0, Math.cos(sun.azimuth - bearing * DEG));
    if (hour < 12) morning += beam;
    else afternoon += beam;
  }
  return { morning, afternoon };
}

/** Splits a side's band into `count` rooms along its long direction. */
function split(side: Side, names: string[], kind: RoomKind): Room[] {
  const zone = ZONES[side];
  const alongX = side === "front" || side === "back";
  const [a, b] = alongX ? [zone.x0, zone.x1] : [zone.z0, zone.z1];
  const step = (b - a) / names.length;
  return names.map((name, i) => ({
    name,
    kind,
    side,
    ...(alongX
      ? { x0: a + i * step, x1: a + (i + 1) * step, z0: zone.z0, z1: zone.z1 }
      : { x0: zone.x0, x1: zone.x1, z0: a + i * step, z1: a + (i + 1) * step }),
  }));
}

/** Room plan for a house whose front faces `frontBearing` degrees, at latitude `lat`. */
export function roomLayout(frontBearing: number, lat: number): Layout {
  const bearings: Record<Side, number> = {
    front: normal(frontBearing),
    right: normal(frontBearing - 90),
    back: normal(frontBearing + 180),
    left: normal(frontBearing + 90),
  };
  const sides = (Object.keys(bearings) as Side[]).map((side) => ({ side, ...exposure(lat, bearings[side]) }));
  const take = (score: (s: (typeof sides)[number]) => number) => {
    const best = sides.reduce((a, b) => (score(b) > score(a) ? b : a));
    sides.splice(sides.indexOf(best), 1);
    return best.side;
  };
  // Hottest afternoon side shields the rest; morning-only side cools down for sleeping;
  // the side with the least sun suits daytime living; the kitchen takes what is left.
  const buffer = take((s) => s.afternoon);
  const bedroom = take((s) => s.morning - s.afternoon);
  const living = take((s) => -(s.morning + s.afternoon));
  const kitchen = sides[0].side;

  const where = (side: Side) => direction(bearings[side]);
  const reasons: Reason[] = [
    {
      kind: "buffer",
      bearing: bearings[buffer],
      text: `Stairs, bath and store on the ${where(buffer)} side: it takes the most afternoon sun, so they shield the rooms you live in.`,
    },
    {
      kind: "bedroom",
      bearing: bearings[bedroom],
      text: `Bedrooms on the ${where(bedroom)} side: sun in the morning only, so they have cooled down by bedtime.`,
    },
    {
      kind: "living",
      bearing: bearings[living],
      text: `Lounge on the ${where(living)} side: the least direct sun, so it stays cooler through the day.`,
    },
    {
      kind: "kitchen",
      bearing: bearings[kitchen],
      text: `Kitchen and dining on the ${where(kitchen)} side, the one left over.`,
    },
  ];

  return {
    rooms: [
      ...split(buffer, NAMES.buffer, "buffer"),
      ...split(bedroom, NAMES.bedroom, "bedroom"),
      ...split(living, NAMES.living, "living"),
      ...split(kitchen, NAMES.kitchen, "kitchen"),
      { name: "Hall", kind: "hall", side: null, ...HALL },
    ],
    reasons,
    bearings,
  };
}

/** True when the sun is up and shining on a wall facing `bearing` degrees. */
export function sunOnSide(bearing: number, sun: { altitude: number; azimuth: number }) {
  return sun.altitude > 0 && Math.cos(sun.azimuth - bearing * DEG) > 0.05;
}
