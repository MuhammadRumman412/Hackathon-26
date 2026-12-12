// Quetta: a compact, thick-walled winter sun house for a cold, dry 1,600 m valley. Same method as designs.ts:
// room outlines tile the plan, walls come from the room edges, openings are placed by point, and every shade
// depth is computed from the sun. Reason texts quote the computed numbers and CLIMATE.QTA.
import { CLIMATE, SUMMER_WIND_SHARE } from "./climate";
import {
  DECEMBER,
  DEG,
  JUNE,
  MAY_1,
  Plan,
  around,
  buildUp,
  coveredArea,
  depthFor,
  dropOf,
  f1,
  f2,
  firstTime,
  glassBy,
  isOpen,
  profileAngle,
  rect,
  shade,
  sunAt,
} from "./kit";
import type { Airflow, Feature, PassiveDesign, Reason, Roof, Room, Shade } from "./types";
import { formatHour } from "../house3d/sun";

export function quetta(): PassiveDesign {
  const climate = CLIMATE.QTA;
  const lat = climate.latitude;
  const H = 2.9; // low ceilings: less air to heat
  const TOWER = 5.4; // stair head (mumty) to the roof, doubles as the night exhaust stack
  const OUT_T = 0.5; // outer walls: 0.45 m stone + insulated lining
  const MASS_T = 0.35; // stone walls round the sunlit rooms
  const IN_T = 0.23;
  const W = 13; // x -6.5 .. 6.5
  const D = 11.5; // y -6 .. 5.5

  const rooms: Room[] = [
    { name: "Bedroom 2", kind: "bedroom", poly: rect(-6.5, -6, -2.5, -1), why: "South-west: big south window for the low winter sun; only a small hooded window and a night vent face west." },
    { name: "Lounge", kind: "living", poly: rect(-2.5, -6, 2.5, -1), why: "Centre of the south front, the warmest room: December sun lands on its dark stone floor." },
    { name: "Master bedroom", kind: "bedroom", poly: rect(2.5, -6, 6.5, -1), why: "South-east: morning and noon winter sun warm it, so it is not cold at bedtime." },
    { name: "Kitchen", kind: "kitchen", poly: rect(-6.5, -1, -2.5, 2.5), why: "Middle of the west side: cooking heat stays in the house in winter; the summer west breeze comes in low here at night." },
    { name: "Dining", kind: "dining", poly: rect(-2.5, -1, 2.5, 2.5), why: "Open to the lounge: warm air drifts in from the sunlit room and on to the north rooms." },
    { name: "Hall", kind: "hall", poly: rect(2.5, -1, 4.5, 2.5), why: "Inner lobby between the entrance and the bedrooms, bath and dining." },
    { name: "Entrance (airlock)", kind: "hall", poly: rect(4.5, -1, 6.5, 2.5), why: "Two doors with a lobby between, set off-line: the January wind never blows straight into the house." },
    { name: "Pantry", kind: "store", poly: rect(-6.5, 2.5, -4, 5.5), why: "North-west buffer off the kitchen: food keeps cool, the living rooms keep warm." },
    { name: "Stairs (to roof)", kind: "stairs", poly: rect(-4, 2.5, -1, 5.5), why: "North buffer; its tower vents the house at night through a high north window." },
    { name: "Bath 2", kind: "bath", poly: rect(-1, 2.5, 1.5, 5.5), why: "North buffer room: needs little sun, shields the dining room from the cold side." },
    { name: "Bath 1", kind: "bath", poly: rect(1.5, 2.5, 4.5, 5.5), why: "North buffer room next to the bedrooms, off the hall." },
    { name: "Coats & boots store", kind: "store", poly: rect(4.5, 2.5, 6.5, 5.5), why: "North-east buffer off the entrance: wet snow boots and coats stay out of the living rooms." },
  ];
  const south = (r: Room) => r.kind === "living" || r.kind === "bedroom";
  const heightOf = (r: Room) => (r.kind === "stairs" ? TOWER : H);
  const plan = new Plan(rooms, {
    finish: "stone",
    height: (r, o) => (o && !isOpen(o) ? Math.max(heightOf(r), heightOf(o)) : heightOf(r)),
    thickness: (r, o) => (!o ? OUT_T : south(r) || south(o) ? MASS_T : IN_T),
    open: [["Lounge", "Dining"]],
  });

  // --- south glass and overhang: the lowest overhang that keeps the 1 May noon sun off the whole window
  // and still lets the December noon sun onto all of the glass.
  const winSill = 0.45;
  const winHead = 2.3;
  const noonJune = sunAt(lat, JUNE, 12).alt;
  const noonDec = sunAt(lat, DECEMBER, 12).alt;
  const noonMay = sunAt(lat, MAY_1, 12).alt;
  let ohH = winHead;
  let ohD = buildUp(depthFor(ohH - winSill, noonMay));
  while (ohH - dropOf(ohD, noonDec) < winHead - 1e-9 && ohH < H - 0.05) {
    ohH = Math.round((ohH + 0.05) * 100) / 100;
    ohD = buildUp(depthFor(ohH - winSill, noonMay));
  }
  const decShadow = ohH - dropOf(ohD, noonDec); // December noon shadow line: above the window head
  const juneShadow = ohH - dropOf(ohD, noonJune); // negative = below the floor
  const decTop = Math.min(winHead, decShadow);
  const decReach = decTop / Math.tan(noonDec * DEG);
  const southOn = firstTime(5, 12, (h) => sunAt(lat, DECEMBER, h).alt > 0 && profileAngle(sunAt(lat, DECEMBER, h), 180) !== null);
  const southOff = firstTime(19, 12, (h) => sunAt(lat, DECEMBER, h).alt > 0 && profileAngle(sunAt(lat, DECEMBER, h), 180) !== null);

  // --- small west and east windows: hood deep enough to keep the June 4 pm / 8 am sun off the sill
  const smallSill = 1.4;
  const smallHead = 2.0;
  const hoodH = 2.15;
  const west4 = sunAt(lat, JUNE, 16);
  const hoodD = buildUp(depthFor(hoodH - smallSill, profileAngle(west4, 270) ?? 90));

  // Night-purge openings: low inlets 0.1-0.45 m, high outlets.
  const ventLo = 0.1;
  const ventHi = 0.45;
  const cleSill = 2.2;
  const cleHead = 2.7;
  const towerSill = 4.3;
  const towerHead = 5.0;

  plan
    // south: big glass, low vents under it for the south-east evening wind
    .on("Bedroom 2", "S", 0.5, "window", 2.6, winSill, winHead)
    .on("Bedroom 2", "S", 0.5, "vent", 1.4, ventLo, ventHi - 0.05)
    .on("Lounge", "S", 0.27, "window", 2.1, winSill, winHead)
    .on("Lounge", "S", 0.73, "window", 2.1, winSill, winHead)
    .on("Lounge", "S", 0.5, "vent", 1.6, ventLo, ventHi - 0.05)
    .on("Master bedroom", "S", 0.5, "window", 2.6, winSill, winHead)
    .on("Master bedroom", "S", 0.5, "vent", 1.4, ventLo, ventHi - 0.05)
    // west: low inlets for the west evening wind, small hooded windows
    .on("Bedroom 2", "W", 0.5, "window", 0.6, smallSill, smallHead)
    .on("Bedroom 2", "W", 0.5, "vent", 1.0, ventLo, ventHi)
    .on("Kitchen", "W", 0.5, "window", 0.9, smallSill - 0.3, smallHead)
    .on("Kitchen", "W", 0.5, "vent", 1.0, ventLo, ventHi)
    // east: one small hooded bedroom window, the entrance
    .on("Master bedroom", "E", 0.5, "window", 0.6, smallSill, smallHead)
    .on("Entrance (airlock)", "E", 0.7, "door", 1.0, 0, 2.2)
    .on("Entrance (airlock)", "E", 0.25, "window", 0.5, smallSill, smallHead)
    // north: small windows, high purge clerestories
    .on("Pantry", "N", 0.5, "window", 0.6, 1.5, 2.1)
    .on("Pantry", "W", 0.5, "vent", 0.6, ventLo, ventHi)
    .on("Stairs (to roof)", "N", 0.5, "clerestory", 1.4, towerSill, towerHead)
    .on("Stairs (to roof)", "W", 0.5, "clerestory", 0.8, towerSill, towerHead)
    .on("Bath 2", "N", 0.5, "clerestory", 1.2, cleSill, cleHead)
    .on("Bath 1", "N", 0.35, "window", 0.6, 1.6, 2.1)
    .on("Bath 1", "N", 0.7, "clerestory", 1.2, cleSill, cleHead)
    .on("Coats & boots store", "N", 0.5, "clerestory", 1.0, cleSill, cleHead)
    // inside: the airlock's two doors are off-line
    .door("Entrance (airlock)", "Hall", 0.25, 0.9, 2.1)
    .door("Entrance (airlock)", "Coats & boots store", 0.5, 0.8, 2.1)
    .door("Hall", "Dining", 0.5, 1.0, 2.1)
    .door("Hall", "Master bedroom", 0.5, 0.9, 2.1)
    .door("Hall", "Bath 1", 0.5, 0.8, 2.1)
    .door("Lounge", "Bedroom 2", 0.8, 0.9, 2.1)
    .door("Kitchen", "Dining", 0.5, 1.0, 2.1)
    .door("Kitchen", "Pantry", 0.5, 0.8, 2.1)
    .door("Dining", "Stairs (to roof)", 0.5, 0.9, 2.1)
    .door("Dining", "Bath 2", 0.5, 0.8, 2.1);

  const bedWest = plan.side("Bedroom 2", "W", 0.5);
  const kitchenWest = plan.side("Kitchen", "W", 0.5);
  const masterEast = plan.side("Master bedroom", "E", 0.5);
  const hooded = (name: string, side: "E" | "W", at: [number, number], w: number): Shade[] => [
    shade("overhang", around(plan.edge(name, side), at, w), hoodH, hoodD),
    shade("fin", around(plan.edge(name, side), at, w), smallSill, hoodD),
  ];
  const shades: Shade[] = [
    shade("overhang", [[-6.5, -6], [6.5, -6]], ohH, ohD),
    ...hooded("Bedroom 2", "W", bedWest, 0.9),
    ...hooded("Kitchen", "W", kitchenWest, 1.2),
    ...hooded("Master bedroom", "E", masterEast, 0.9),
  ];

  const roofTop = H + 0.45; // slab + 100 mm insulation + mud-and-brick tiles
  const roofs: Roof[] = [
    { kind: "flat-insulated", poly: rect(-W / 2, -6, W / 2, D - 6), height: roofTop, eave: 0.2 },
    { kind: "flat-insulated", poly: rect(-4, 2.5, -1, 5.5), height: TOWER + 0.3 },
  ];

  const reach = Math.min(decReach, 5 - OUT_T / 2);
  const features: Feature[] = [
    { kind: "thermal-mass-floor", at: [-4.5, -6 + reach / 2], size: [4, reach], label: "Dark stone floor where the winter sun lands" },
    { kind: "thermal-mass-floor", at: [0, -6 + reach / 2], size: [5, reach], label: "Dark slate floor: stores December sun for the night" },
    { kind: "thermal-mass-floor", at: [4.5, -6 + reach / 2], size: [4, reach], label: "Dark stone floor where the winter sun lands" },
    { kind: "tree", at: [-10.5, -9.5], size: [6, 6], height: 7, label: "Apricot tree: summer shade on the west, bare in winter" },
  ];

  const airflow: Airflow[] = [
    {
      label: "Summer night: west wind in low through the kitchen, out high through the stair tower",
      season: "summer",
      time: "night",
      path: [[-9.5, 0.75, 0.4], [-6.5, 0.75, 0.3], [-4.5, 0.75, 0.8], [-2.5, 0.75, 1.4], [-1.5, 1.8, 2.0], [-2.5, 2.5, 2.2], [-2.5, 4.2, 3.6], [-2.5, 5.5, 4.7], [-2.5, 7.5, 5.4]],
    },
    {
      label: "Summer night: south-east wind in low through the lounge, out the north clerestory",
      season: "summer",
      time: "night",
      path: [[1, -9, 0.4], [0, -6, 0.3], [0, -3.5, 0.9], [0, 0.5, 1.6], [0.25, 2.5, 2.0], [0.25, 4.5, 2.3], [0.25, 5.5, 2.45], [0.25, 7.5, 3.2]],
    },
    {
      label: "Summer night: through the master bedroom and hall to Bath 1",
      season: "summer",
      time: "night",
      path: [[5, -9, 0.4], [4.5, -6, 0.3], [4, -3.5, 0.9], [3.5, -1, 1.6], [3.5, 1, 1.8], [3.5, 2.5, 2.0], [3.6, 4.5, 2.3], [3.6, 5.5, 2.45], [3.6, 7.5, 3.2]],
    },
    {
      label: "Winter day: sun-warmed air from the lounge to the north rooms, cool air back along the floor",
      season: "winter",
      time: "day",
      path: [[0, -4.5, 0.4], [0, -4, 2.0], [0, -1.5, 2.7], [0.25, 1.5, 2.6], [0.25, 2.5, 1.9], [0.25, 4, 1.2], [0.25, 3, 0.3], [0, 0, 0.2], [0, -3.5, 0.2], [0, -4.5, 0.4]],
    },
    {
      label: "Winter day: warm air from the master bedroom along the hall",
      season: "winter",
      time: "day",
      path: [[4.5, -4.5, 0.4], [4.5, -3.5, 2.0], [3.5, -1.5, 2.0], [3.5, -1, 1.9], [3.5, 1.5, 2.0], [2.5, 0.75, 1.9], [1.5, 0.75, 1.6]],
    },
  ];

  // Compactness: outside wall per m² of floor against a 2:1 bar of the same area.
  const perimeter = 2 * (W + D);
  const area = coveredArea(rooms);
  const barPerimeter = 3 * Math.sqrt(2 * W * D);
  const saved = Math.round((1 - perimeter / barPerimeter) * 100);
  const glass = glassBy(plan.walls);
  const nightMin = climate.hottestMonthMeanMaxC - climate.summerDailySwingC;
  const westShare = Math.round(SUMMER_WIND_SHARE.QTA * 100);

  const reasons: Reason[] = [
    {
      part: "orientation",
      title: "Compact, near-square, facing due south",
      text: `Quetta needs heat far more than cooling: ${climate.heatingDegreeDays} heating degree-days against ${climate.coolingDegreeDays} cooling. The ${W} x ${D} m plan (${area} m²) has ${f1(perimeter)} m of outside wall, ${saved}% less than a long 2:1 bar of the same floor, and its whole ${W} m south front takes the strong, clear winter sun (${f1(noonDec)}° at December noon).`,
    },
    {
      part: "plan",
      title: "Sun rooms south, buffer rooms north",
      text: `The lounge and both bedrooms make the 5 m deep south strip, where the December sun reaches ${f1(decReach)} m in. Pantry, stairs, baths and the boot store line the north (3 m deep) with small, high windows; kitchen, dining and hall sit in the middle, so every heated room has another room, not the January night (${f1(climate.coldestMonthMeanMinC)} °C), on its north side.`,
    },
    {
      part: "plan",
      title: "Entrance airlock on the east",
      text: "You come in through two doors with a 2 x 3.5 m lobby between them, set off-line, so cold air and snow never blow straight into the house; coats and wet boots go in the store off the lobby. The only outside door is on the east, away from the cold north and the sun-catching south.",
    },
    {
      part: "shading",
      title: `Overhang ${f2(ohD)} m deep at ${f2(ohH)} m over the south glass`,
      text: `Sized so the noon sun stays off the glass from 1 May (sun ${f1(noonMay)}° high): at June noon (${f1(noonJune)}°) its shadow ends ${juneShadow < 0 ? "below the floor" : `${f1(juneShadow)} m above the floor`}. At December noon (${f1(noonDec)}°) the shadow line stays ${f2(decShadow)} m up, above the ${f1(winHead)} m window heads, so the whole window is in sun and it reaches ${f1(decReach)} m across the floor. In December the south wall is in sun from ${southOn === null ? "sunrise" : formatHour(southOn)} to ${southOff === null ? "sunset" : formatHour(southOff)}.`,
    },
    {
      part: "windows",
      title: "Big glass south, small glass everywhere else",
      text: `Glass: ${f1(glass.S)} m² facing south, double-glazed against frost, against ${f1(glass.N)} m² north, ${f1(glass.W)} m² west and ${f1(glass.E)} m² east. The small east and west windows get box hoods and fins ${f2(hoodD)} m deep, enough to keep the June 4 pm sun (${f1(west4.alt)}° high from ${Math.round(west4.az)}°) off the sill.`,
    },
    {
      part: "mass",
      title: "0.5 m stone walls and dark slate floors",
      text: `Outer walls are ${f2(OUT_T)} m of local stone with an insulated lining; the ${f2(MASS_T)} m stone walls and dark slate floors round the sunlit rooms soak up the winter day's sun and give it back through the frosty night. In July the same mass flattens a ${f1(climate.summerDailySwingC)} °C daily swing: afternoons of ${f1(climate.hottestMonthMeanMaxC)} °C, nights of ${f1(nightMin)} °C.`,
    },
    {
      part: "roof",
      title: `Insulated flat roof, ${f1(H)} m ceilings`,
      text: `Warm air rises, so the roof loses the most heat on a winter night: an insulated slab under mud-and-brick tiles keeps it in, and carries the snow. The ${f1(H)} m ceilings mean less air to heat than the usual 3.2-3.6 m. In June the sun is ${f1(noonJune)}° high, almost overhead, and the same insulation keeps its heat out.`,
    },
    {
      part: "ventilation",
      title: "Summer night flushing, sealed by day",
      text: `The air is dry (${climate.summerHumidityPct}% in July) and nights drop to ${f1(nightMin)} °C. After sunset open the low vents (${f2(ventLo)}-${f2(ventHi)} m) on the west and south, where ${westShare}% of the evening wind comes from the west at ${f1(climate.summerWindSpeedMs)} m/s and nearly as often from the south-east, and the high north clerestories (${f1(cleSill)}-${f1(cleHead)} m) and the stair tower (${f1(towerSill)}-${f1(towerHead)} m): warm air leaves at the top. Shut up again by mid-morning.`,
    },
    {
      part: "landscape",
      title: "Apricot tree to the south-west",
      text: `The June afternoon sun comes from the west (${Math.round(west4.az)}° at 4 pm, only ${f1(west4.alt)}° high), too low for any overhang. An apricot tree to the south-west shades that side in summer and drops its leaves in winter, when every hour of the ${f1(noonDec)}° December sun is needed.`,
    },
  ];

  return {
    city: "QTA",
    name: "Thick-walled winter sun house",
    idea: "A compact stone house that lets the strong winter sun deep onto dark floors through big south windows, keeps the heat in with thick walls, an airlock and north buffer rooms, and flushes out summer heat on cool dry nights.",
    climate,
    mainFacing: 180,
    area,
    walls: plan.walls,
    rooms,
    shades,
    roofs,
    features,
    airflow,
    reasons,
  };
}
