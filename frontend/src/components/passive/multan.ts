// Multan: thick-walled stack-vent house. Built with the same kit as the other cities (kit.ts): room outlines
// tile the plan, walls come from the room edges, openings are placed by point and every shade depth is
// computed from the sun. The Reason texts quote the computed numbers and CLIMATE.MUX (climate.ts).
import { CLIMATE, SUMMER_WIND_SHARE } from "./climate";
import {
  DEG,
  DECEMBER,
  JUNE,
  Plan,
  around,
  buildUp,
  coveredArea,
  depthFor,
  dropOf,
  f1,
  f2,
  glassBy,
  isOpen,
  profileAngle,
  rect,
  shade,
  sunAt,
} from "./kit";
import type { Airflow, Feature, PassiveDesign, Reason, Roof, Room, Shade } from "./types";

/** 1 April: Multan's hot season starts a month before the kit's 1 May; the verandah is sized from here. */
const APRIL_1 = 91;

/** Lowest angle the sun makes on a south wall over one day (5-minute steps), degrees; 90 if it never reaches it. */
function lowestSouthProfile(lat: number, day: number): number {
  let low = 90;
  for (let h = 4; h <= 20; h += 5 / 60) {
    const p = profileAngle(sunAt(lat, day, h), 180);
    if (p !== null) low = Math.min(low, p);
  }
  return low;
}

/** "12 September" for a day of the year. */
function dateOf(day: number): string {
  return new Date(Date.UTC(2023, 0, day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

export function multan(): PassiveDesign {
  const climate = CLIMATE.MUX;
  const lat = climate.latitude;
  const H = 3.4; // rooms
  const HALL_H = 4.8; // tall central hall: hot air rises above head height
  const VAULT_RISE = 1.5;
  const PARAPET = 4.5; // outer walls run up into a parapet round the sleeping roof
  const TOWER = 6.0; // stair head (mumty) to the roof
  const VER_H = 3.0; // underside of the verandah roof
  const VER_TOP = VER_H + 0.25;
  const SEAT = 1.5; // strip of verandah floor kept in noon shade: room for a charpai along the wall
  const CHIMNEY_H = 8.5;

  // --- the verandah depth comes from the sun: the roof edge's noon shadow must land SEAT m clear of the wall
  const aprilProfile = lowestSouthProfile(lat, APRIL_1);
  const VD = buildUp(depthFor(VER_H, aprilProfile) + SEAT);
  const y0 = -4 - VD; // south line of the verandah and the two rooms that flank it

  const rooms: Room[] = [
    { name: "Store", kind: "store", poly: rect(-8, y0, -4, -3.5), why: "South-west corner: a buffer that takes the hot afternoon side, and closes the verandah's west end against the low sun." },
    { name: "Bath 2", kind: "bath", poly: rect(-8, -3.5, -4, -1), why: "West buffer: needs no view, only a small high jaali." },
    { name: "Stairs (to roof)", kind: "stairs", poly: rect(-8, -1, -4, 2.5), why: "West buffer and stair to the roof, where the family sleeps on summer nights; its tower vents at the top." },
    { name: "Kitchen", kind: "kitchen", poly: rect(-8, 2.5, -4, 7), why: "North-west: cooking heat stays on the hot west side; it opens onto the shaded court." },
    { name: "Verandah (dalan)", kind: "verandah", poly: rect(-4, y0, 4, -4), why: "Deep south verandah recessed between two rooms: noon shade on the hall wall and a cool place to sit at dusk." },
    { name: "Central hall", kind: "living", poly: rect(-4, -4, 4, 2.5), why: `${f1(HALL_H)} m high under a brick vault: hot air rises out of reach and leaves by the solar chimney and clerestories.` },
    { name: "North court", kind: "courtyard", poly: rect(-4, 2.5, 4, 7), why: "Shaded garden court: vines overhead, a pool and plants cool and clean the air the hall breathes in." },
    { name: "Master bedroom", kind: "bedroom", poly: rect(4, y0, 8.5, -2.5), why: "South-east: only morning sun on its blind east wall; opens onto the verandah and closes its east end." },
    { name: "Bath 1", kind: "bath", poly: rect(4, -2.5, 8.5, 0), why: "En-suite to the master bedroom; a buffer on the east wall." },
    { name: "Bedroom 2", kind: "bedroom", poly: rect(4, 0, 8.5, 3.5), why: "East side, off the hall: cooled by morning, high jaali for the night air." },
    { name: "Bedroom 3", kind: "bedroom", poly: rect(4, 3.5, 8.5, 7), why: "North-east, opens onto the shaded court; steady north light." },
  ];
  const heightOf = (r: Room) => (r.kind === "stairs" ? TOWER : r.kind === "living" ? HALL_H : H);
  const plan = new Plan(rooms, {
    finish: "brick",
    height: (r, o) => (!o || isOpen(o) ? Math.max(heightOf(r), PARAPET) : Math.max(heightOf(r), heightOf(o))),
    thickness: (_r, o) => (o && !isOpen(o) ? 0.23 : 0.45),
  });

  // --- sun numbers
  const noonJune = sunAt(lat, JUNE, 12).alt;
  const noonDec = sunAt(lat, DECEMBER, 12).alt;
  const juneStrip = VD - depthFor(VER_H, noonJune); // shaded verandah floor at June noon
  // Days round midsummer on which the verandah keeps every ray off the hall's south wall.
  const wallShaded = (day: number) => {
    for (let h = 4; h <= 20; h += 5 / 60) {
      const p = profileAngle(sunAt(lat, day, h), 180);
      if (p !== null && dropOf(VD, p) < VER_H) return false;
    }
    return true;
  };
  let shadeFrom = JUNE;
  while (shadeFrom > 1 && wallShaded(shadeFrom - 1)) shadeFrom--;
  let shadeTo = JUNE;
  while (shadeTo < 365 && wallShaded(shadeTo + 1)) shadeTo++;
  // December: the low sun gets under the verandah roof onto the lower part of the hall's south doors.
  const decLitTop = Math.max(0, VER_H - dropOf(VD, noonDec));
  const decReach = decLitTop / Math.tan(noonDec * DEG);

  // Hall wall above the verandah roof: chajja keeps it in shade from 1 April too.
  const HALL_CHAJJA = 4.5;
  const hallD = buildUp(depthFor(HALL_CHAJJA - VER_TOP, aprilProfile));
  const clereSill = 3.6;
  const clereHead = 4.3;
  const decClereTop = Math.min(clereHead, HALL_CHAJJA - dropOf(hallD, noonDec));

  // Master bedroom's small south window: chajja over it, same 1 April sun.
  const bedSill = 1.2;
  const bedHead = 2.1;
  const bedChajjaH = 2.4;
  const bedD = buildUp(depthFor(bedChajjaH - bedSill, aprilProfile));

  // West: the June 4 pm sun, too low for any overhang.
  const west4 = sunAt(lat, JUNE, 16);
  const west4Profile = profileAngle(west4, 270) ?? 0;

  plan
    // hall south front under the verandah: central door, two windows, low night-air vents
    .on("Central hall", "S", 0.5, "door", 1.5, 0, 2.4)
    .on("Central hall", "S", 0.2, "window", 1.2, 0.9, 2.2)
    .on("Central hall", "S", 0.2, "vent", 1.2, 0.1, 0.5)
    .on("Central hall", "S", 0.8, "window", 1.2, 0.9, 2.2)
    .on("Central hall", "S", 0.8, "vent", 1.2, 0.1, 0.5)
    .on("Central hall", "S", 0.5, "clerestory", 3.6, clereSill, clereHead)
    // hall north wall onto the court: low jaali inlets beside the pool, door, high outlets
    .on("Central hall", "N", 0.35, "jaali", 1.4, 0.1, 0.9)
    .on("Central hall", "N", 0.65, "door", 1.2, 0, 2.4)
    .on("Central hall", "N", 0.875, "jaali", 1.2, 0.1, 0.9)
    .on("Central hall", "N", 0.35, "clerestory", 1.6, 3.8, 4.5)
    .on("Central hall", "N", 0.75, "clerestory", 1.6, 3.8, 4.5)
    // inside doors off the hall
    .door("Central hall", "Bath 2", 0.5, 0.8)
    .door("Central hall", "Stairs (to roof)", 0.5, 1.0)
    .door("Master bedroom", "Bath 1", 0.75, 0.8)
    .door("Central hall", "Bedroom 2", 0.5, 0.9)
    // store off the verandah
    .on("Verandah (dalan)", "W", 0.5, "door", 1.0, 0, 2.1)
    // west wall: only small high jaali
    .on("Bath 2", "W", 0.5, "jaali", 0.6, 2.2, 2.8)
    .on("Stairs (to roof)", "W", 0.5, "jaali", 0.8, 4.6, 5.4)
    .on("Stairs (to roof)", "S", 0.5, "jaali", 0.8, 4.6, 5.4)
    .on("Kitchen", "W", 0.5, "jaali", 0.6, 2.4, 3.0)
    // kitchen: door and window onto the court, north window
    .on("Kitchen", "E", 0.3, "door", 0.9, 0, 2.1)
    .on("Kitchen", "E", 0.72, "window", 1.0, 1.0, 2.1)
    .on("Kitchen", "N", 0.5, "window", 1.2, 1.1, 2.1)
    .door("Kitchen", "Stairs (to roof)", 0.5, 0.9)
    // master bedroom: small south window over a low night vent, jaali onto the verandah, high jaali east
    .on("Master bedroom", "S", 0.5, "window", 1.0, bedSill, bedHead)
    .on("Master bedroom", "S", 0.5, "vent", 1.2, 0.1, 0.5)
    .on("Verandah (dalan)", "E", 0.75, "door", 0.9, 0, 2.1)
    .on("Verandah (dalan)", "E", 0.25, "jaali", 1.0, 1.5, 2.4)
    .on("Master bedroom", "E", 0.5, "jaali", 1.2, 2.4, 3.1)
    .on("Bath 1", "E", 0.5, "jaali", 0.6, 2.2, 2.8)
    .on("Bedroom 2", "E", 0.5, "jaali", 1.2, 2.4, 3.1)
    .hole([4, 3], "jaali", 0.6, 1.5, 2.4)
    // bedroom 3: door and window onto the court, north window, high jaali east
    .hole([4, 4.4], "door", 0.9, 0, 2.1)
    .hole([4, 6.0], "window", 0.9, 1.0, 2.1)
    .on("Bedroom 3", "N", 0.5, "window", 1.2, 1.0, 2.1)
    .on("Bedroom 3", "E", 0.5, "jaali", 1.2, 2.4, 3.1);

  const bedWin = plan.side("Master bedroom", "S", 0.5);
  const shades: Shade[] = [
    shade("chajja", plan.edge("Central hall", "S"), HALL_CHAJJA, hallD),
    shade("chajja", around(plan.edge("Master bedroom", "S"), bedWin, 1.6), bedChajjaH, bedD),
    shade("pergola", plan.edge("Central hall", "N"), 3.0, 4.5),
  ];

  const roofs: Roof[] = [
    { kind: "cool-white", poly: rect(-8, y0, -4, -1), height: H + 0.25 },
    { kind: "cool-white", poly: rect(-8, 2.5, -4, 7), height: H + 0.25 },
    { kind: "cool-white", poly: rect(-8, -1, -4, 2.5), height: TOWER + 0.2 },
    { kind: "cool-white", poly: rect(4, y0, 8.5, 7), height: H + 0.25 },
    { kind: "cool-white", poly: rect(-4, y0, 4, -4), height: VER_TOP },
    { kind: "vault", poly: rect(-4, -4, 4, 2.5), height: HALL_H + VAULT_RISE },
  ];

  const CHIMNEY: [number, number] = [-3.0, 1.55];
  const POOL: [number, number] = [-1.2, 4.3];
  const features: Feature[] = [
    { kind: "solar-chimney", at: CHIMNEY, size: [1.2, 1.2], height: CHIMNEY_H, facing: 180, label: `Solar chimney, ${f1(CHIMNEY_H)} m: sun on its glazed south face heats the shaft and pulls hall air up and out` },
    { kind: "water", at: POOL, size: [2.2, 1.0], label: "Shallow pool before the low jaali: evaporative cooling of the incoming air" },
    { kind: "trellis-vines", at: [0, 7], size: [7.6, 0.3], height: 2.6, facing: 0, label: "Vine screen on the court's open side: catches dust" },
    { kind: "tree", at: [-12, -1], size: [6, 6], height: 9, label: "Neem tree west of the house: shade from the afternoon sun" },
    { kind: "tree", at: [-2, 11], size: [5, 5], height: 8, label: "Shisham in the north garden: shade and a dust screen" },
    { kind: "tree", at: [4.5, 10.5], size: [4.5, 4.5], height: 7, label: "Shisham in the north garden" },
  ];

  const airflow: Airflow[] = [
    {
      label: "Summer day: court air cooled over the pool, in low through the jaali, up and out by the solar chimney",
      season: "summer",
      time: "day",
      path: [[-1.2, 11, 1.4], [-1.2, 7, 1.0], [-1.2, 4.3, 0.4], [-1.2, 2.5, 0.4], [-1.0, 0, 0.9], [-2.4, 1.0, 2.8], [CHIMNEY[0], CHIMNEY[1], HALL_H], [CHIMNEY[0], CHIMNEY[1], CHIMNEY_H + 0.6]],
    },
    {
      label: "Summer night: the south evening wind through the verandah and hall, out by the high north clerestories",
      season: "summer",
      time: "night",
      path: [[-2.4, y0 - 4, 1.4], [-2.4, y0, 0.8], [-2.4, -4, 0.3], [-2.0, -1.5, 1.2], [-1.2, 1.8, 3.6], [-1.2, 2.5, 4.15], [-1.2, 4.5, 4.8], [-1.2, 7, 5.4]],
    },
    {
      label: "Summer night: south wind in low through the master bedroom, out by its high east jaali",
      season: "summer",
      time: "night",
      path: [[6.25, y0 - 4, 1.2], [6.25, y0, 0.3], [6.5, y0 + 2, 1.4], [8.0, y0 + 2.2, 2.75], [8.5, y0 + 2.2, 2.75], [10, y0 + 2.2, 3.6]],
    },
    {
      label: "Summer night: the stair tower vents warm air at the top",
      season: "summer",
      time: "night",
      path: [[0.5, -3.5, 0.3], [-2.0, 0.5, 1.6], [-4, 0.75, 1.8], [-6.0, 0.75, 3.8], [-8, 0.75, 5.0], [-9.5, 0.75, 5.8]],
    },
  ];

  const glass = glassBy(plan.walls);
  const nightMin = climate.hottestMonthMeanMaxC - climate.summerDailySwingC;
  const stack = CHIMNEY_H - 0.5; // pool-level inlet to the chimney cap
  const reasons: Reason[] = [
    {
      part: "orientation",
      title: "Built against the heat: closed outside, open to a shaded court",
      text: `Multan needs cooling five times more than heating (${climate.coolingDegreeDays} cooling degree-days against ${climate.heatingDegreeDays} heating), with June afternoons of ${f1(climate.hottestMonthMeanMaxC)} °C and dust storms in summer. So the outer walls stay almost blind, and the house opens only south under a deep verandah and north onto its own shaded garden court.`,
    },
    {
      part: "plan",
      title: "Buffer rooms on the west, bedrooms on the east",
      text: `The June 4 pm sun comes from ${Math.round(west4.az)}°, only ${f1(west4.alt)}° high (${f1(west4Profile)}° on the west wall), far too low for an overhang. Store, bath, stair tower and kitchen form a 4 m deep shield along the west; the bedrooms line the east, where only morning sun falls. Covered area ${coveredArea(rooms)} m² round a ${f1(HALL_H)} m tall central hall.`,
    },
    {
      part: "shading",
      title: `${f2(VD)} m deep south verandah, ${f2(hallD)} m chajja above it`,
      text: `Sized from the 1 April sun (lowest angle on a south wall ${f1(aprilProfile)}°): the ${f1(VER_H)} m roof edge's shadow lands ${f1(SEAT)} m clear of the wall, room for a charpai. From ${dateOf(shadeFrom)} to ${dateOf(shadeTo)} no sun touches the hall's south wall at any hour; at June noon (${f1(noonJune)}°) ${f1(juneStrip)} m of floor is in shade. A ${f2(hallD)} m chajja at ${f1(HALL_CHAJJA)} m shades the ${f1(HALL_H - VER_TOP)} m of hall wall above the verandah roof by the same rule, and the master bedroom's south window gets a ${f2(bedD)} m one. In December (${f1(noonDec)}°) the sun reaches ${f1(decReach)} m into the hall under the verandah and shines through the clerestory up to ${f2(decClereTop)} m.`,
    },
    {
      part: "windows",
      title: "Small openings, jaali instead of glass",
      text: `Glass: ${f1(glass.S)} m² facing south (all under the verandah or a chajja), ${f1(glass.N)} m² north, ${f1(glass.E)} m² east and ${f1(glass.W)} m² west, the last two only onto the shaded court. Every other opening on the east and west is a small high jaali that lets hot air out under the ceiling and keeps sun and dust out.`,
    },
    {
      part: "mass",
      title: "0.45 m brick walls, 3.4 m rooms",
      text: `June days swing ${f1(climate.summerDailySwingC)} °C, from ${f1(nightMin)} °C at night to ${f1(climate.hottestMonthMeanMaxC)} °C. Solid 0.45 m brick soaks up the afternoon heat and releases it after dark, when night air can carry it away; ${f1(H)} m rooms and the ${f1(HALL_H)} m hall keep the warm layer above head height.`,
    },
    {
      part: "roof",
      title: "Brick vault over the hall, cool-white roofs to sleep on",
      text: `At June noon the sun is ${f1(noonJune)}° high, so the roof takes more sun than any wall. The hall's brick vault (rising ${f1(VAULT_RISE)} m) always has half its curve in shade and a tall air space under it; the other roofs are white and reflective, with a ${f1(PARAPET - H - 0.25)} m parapet round the terrace where the family sleeps on summer nights.`,
    },
    {
      part: "ventilation",
      title: "Stack ventilation by day: in low, out by the solar chimney",
      text: `With the doors shut, the sun heats the ${f1(CHIMNEY_H)} m solar chimney's glazed south face and the warm shaft draws air up ${f1(stack)} m from the low jaali (0.1-0.9 m) on the court side. At ${climate.summerHumidityPct}% June humidity the air is dry enough to cool as it passes over the pool, and the jaali and vines catch dust on the way in.`,
    },
    {
      part: "ventilation",
      title: "Night flushing with the south evening wind",
      text: `On ${Math.round(SUMMER_WIND_SHARE.MUX * 100)}% of summer evenings the wind blows from the south at ${f1(climate.summerWindSpeedMs)} m/s, straight into the verandah. After sunset open the low south vents (0.1-0.5 m) and the high north clerestories and stair-tower jaali: night air at ${f1(nightMin)} °C sweeps the hall and bedrooms and cools the brick for the next day. Close up by mid-morning.`,
    },
    {
      part: "landscape",
      title: "Neem on the west, vines and shisham on the north",
      text: `A neem west of the house takes the low ${Math.round(west4.az)}° afternoon sun before it reaches the wall. Vines on the court's pergola and screen, a shallow pool and two shisham trees in the north garden keep the court cool and catch summer dust, so the air the hall draws in is shaded, cleaner and cooler.`,
    },
  ];

  return {
    city: "MUX",
    name: "Thick-walled stack-vent house",
    idea: "A thick brick house closed to the sun, whose tall central hall draws cool air in low from a shaded north court with a pool and lets it out high through a solar chimney, and is flushed by the south wind at night.",
    climate,
    mainFacing: 180,
    area: coveredArea(rooms),
    walls: plan.walls,
    rooms,
    shades,
    roofs,
    features,
    airflow,
    reasons,
  };
}
