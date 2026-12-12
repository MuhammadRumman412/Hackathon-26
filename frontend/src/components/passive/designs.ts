// One passive solar house per city, built by code so the geometry stays consistent: room outlines tile the
// plan, walls are derived from the room edges (shared edge = interior wall, free edge = exterior wall),
// openings are placed on those walls by point, and every shade depth is computed from the sun (sun.ts).
// The Reason texts quote the computed numbers and the TMYx climate facts (climate.ts).
import { CLIMATE, SUMMER_WIND_SHARE } from "./climate";
import {
  DEG,
  DECEMBER,
  EPS,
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
  rotate,
  shade,
  sunAt,
  type Sun,
} from "./kit";
import { multan } from "./multan";
import { quetta } from "./quetta";
import type { Airflow, DesignCity, Feature, PassiveDesign, Reason, Roof, Room, Shade } from "./types";
import { formatHour } from "../house3d/sun";

// ================================================================= Islamabad: south-facing sun-trap

function islamabad(): PassiveDesign {
  const climate = CLIMATE.ISB;
  const lat = climate.latitude;
  const H = 3.2; // room height
  const TOWER = 4.6; // stair tower doubles as an exhaust stack
  const SUN_H = 2.9; // sunspace (lean-to) height

  const rooms: Room[] = [
    { name: "Stairs (to roof)", kind: "stairs", poly: rect(-9.5, -4, -6.5, 0.5), why: "West end buffer: takes the hot afternoon sun so the living rooms don't; its tower vents warm air out at night." },
    { name: "Kitchen", kind: "kitchen", poly: rect(-9.5, 0.5, -4.5, 4), why: "North-west corner: cooking heat and the west sun stay away from the living rooms; steady north light to work by." },
    { name: "Dining", kind: "dining", poly: rect(-6.5, -4, -3, 0.5), why: "Faces south and opens onto the lounge, so winter sun warms both." },
    { name: "Lounge", kind: "living", poly: rect(-3, -4, 3, 0.5), why: "Centre of the south front, behind the sunspace: the warmest room in winter." },
    { name: "Sunspace", kind: "sunspace", poly: rect(-3, -6.4, 3, -4), why: "Glazed winter sun-trap on a dark stone floor; in summer the glass slides open and it becomes a shaded verandah." },
    { name: "Bedroom 2", kind: "bedroom", poly: rect(3, -4, 6.25, 0.5), why: "Faces due south: low winter sun in, high summer sun kept off by the overhang." },
    { name: "Master bedroom", kind: "bedroom", poly: rect(6.25, -4, 9.5, 0.5), why: "South-east corner: winter sun from mid-morning, only a small hooded window east." },
    { name: "Hall", kind: "hall", poly: [[-4.5, 0.5], [9.5, 0.5], [9.5, 1.7], [-1, 1.7], [-1, 4], [-4.5, 4]], why: "North entrance and corridor: an air lock against cold north winds, and the route for night air to leave." },
    { name: "Bath 1", kind: "bath", poly: rect(-1, 1.7, 2, 4), why: "North buffer room: needs little light or heat, shields the bedrooms from the cold side." },
    { name: "Bath 2", kind: "bath", poly: rect(2, 1.7, 5, 4), why: "North buffer room next to the bedrooms." },
    { name: "Laundry & store", kind: "store", poly: rect(5, 1.7, 9.5, 4), why: "North-east buffer: storage needs no sun." },
  ];
  const heightOf = (r: Room) => (r.kind === "stairs" ? TOWER : r.kind === "sunspace" ? SUN_H : H);
  const plan = new Plan(rooms, {
    finish: "plaster",
    height: (r, o) => (o && !isOpen(o) ? Math.max(heightOf(r), heightOf(o)) : heightOf(r)),
    thickness: (r, o) => {
      if (r.kind === "sunspace" && !o) return 0.12; // glazed frame walls
      if (o?.kind === "sunspace" || r.kind === "sunspace") return 0.4; // the old outer wall: heat store
      return o ? 0.23 : 0.4;
    },
    open: [["Dining", "Lounge"]],
  });

  // --- south shading, computed from the sun
  const winSill = 0.6;
  const winHead = 2.4;
  const ohH = 2.7;
  const noonJune = sunAt(lat, JUNE, 12).alt;
  const noonDec = sunAt(lat, DECEMBER, 12).alt;
  const noonMay = sunAt(lat, MAY_1, 12).alt;
  const ohD = buildUp(depthFor(ohH - winSill, noonMay));
  const juneShadow = ohH - dropOf(ohD, noonJune); // height the June noon shadow line reaches (negative = below floor)
  const decTop = Math.min(winHead, ohH - dropOf(ohD, noonDec));
  const decReach = decTop / Math.tan(noonDec * DEG);

  const ssSill = 0.3;
  const ssHead = 2.6;
  const ssOhH = 2.75;
  const ssD = buildUp(depthFor(ssOhH - ssSill, noonMay));
  const ssDecTop = Math.min(ssHead, ssOhH - dropOf(ssD, noonDec));
  const ssReach = ssDecTop / Math.tan(noonDec * DEG);
  const loungeReach = Math.max(0, ssReach - 2.4);

  // --- small west and east windows: hood deep enough to keep the June 4 pm / 8 am sun off the sill
  const smallSill = 1.4;
  const smallHead = 2.0;
  const hoodH = 2.1;
  const west4 = sunAt(lat, JUNE, 16);
  const hoodD = buildUp(depthFor(hoodH - smallSill, profileAngle(west4, 270) ?? 90));

  plan
    // south glass, low summer-night inlet vents under it
    .on("Dining", "S", 0.5, "window", 2.0, winSill, winHead)
    .on("Dining", "S", 0.5, "vent", 1.6, 0.1, 0.45)
    .on("Bedroom 2", "S", 0.5, "window", 1.8, winSill, winHead)
    .on("Bedroom 2", "S", 0.5, "vent", 1.4, 0.1, 0.45)
    .on("Master bedroom", "S", 0.5, "window", 1.8, winSill, winHead)
    .on("Master bedroom", "S", 0.5, "vent", 1.4, 0.1, 0.45)
    .on("Master bedroom", "E", 0.5, "window", 0.6, smallSill, smallHead)
    // sunspace glass
    .on("Sunspace", "S", 0.2, "window", 2.0, ssSill, ssHead)
    .on("Sunspace", "S", 0.5, "door", 1.2, 0, ssHead)
    .on("Sunspace", "S", 0.8, "window", 2.0, ssSill, ssHead)
    .on("Sunspace", "E", 0.5, "window", 1.2, ssSill, ssHead)
    .on("Sunspace", "W", 0.5, "window", 1.2, ssSill, ssHead)
    // lounge <-> sunspace: glazed doors, low and high vents for the warm-air loop
    .door("Lounge", "Sunspace", 0.25, 1.8, 2.4)
    .door("Lounge", "Sunspace", 0.75, 1.8, 2.4)
    .hole([0, -4], "vent", 1.0, 0.05, 0.35)
    .hole([0, -4], "clerestory", 1.0, 2.6, 3.0)
    // north side: small windows, entrance, purge clerestories
    .on("Kitchen", "N", 0.15, "door", 0.9, 0, 2.1)
    .on("Kitchen", "N", 0.6, "window", 1.2, 1.1, 2.0)
    .on("Kitchen", "W", 0.5, "window", 0.6, smallSill, smallHead)
    .hole([-2.75, 4], "door", 1.1, 0, 2.2)
    .hole([-2.75, 4], "clerestory", 2.4, 2.5, 2.95)
    .hole([9.5, 1.1], "window", 0.6, 1.2, 2.0)
    .on("Bath 1", "N", 0.5, "window", 0.6, 1.8, 2.4)
    .on("Bath 2", "N", 0.5, "window", 0.6, 1.8, 2.4)
    .on("Laundry & store", "N", 0.3, "window", 0.9, 1.2, 2.1)
    .on("Laundry & store", "N", 0.75, "clerestory", 1.5, 2.5, 2.95)
    // stair tower: high outlets on its leeward (south, west) faces
    .on("Stairs (to roof)", "S", 0.5, "clerestory", 1.2, 3.6, 4.3)
    .on("Stairs (to roof)", "W", 0.5, "clerestory", 0.8, 3.6, 4.3)
    // inside
    .door("Kitchen", "Dining", 0.5)
    .door("Kitchen", "Hall", 0.5)
    .door("Stairs (to roof)", "Dining", 0.85)
    .door("Lounge", "Hall", 0.5, 1.2, 2.2)
    .door("Bedroom 2", "Hall", 0.3)
    .door("Master bedroom", "Hall", 0.3)
    .door("Bath 1", "Hall", 0.5, 0.8)
    .door("Bath 2", "Hall", 0.5, 0.8)
    .door("Laundry & store", "Hall", 0.3, 0.8);

  const kitchenWin = plan.side("Kitchen", "W", 0.5);
  const masterEast = plan.side("Master bedroom", "E", 0.5);
  const shades: Shade[] = [
    shade("overhang", plan.edge("Dining", "S"), ohH, ohD),
    shade("overhang", [[3, -4], [9.5, -4]], ohH, ohD),
    shade("overhang", plan.edge("Sunspace", "S"), ssOhH, ssD, 0.3),
    shade("overhang", around(plan.edge("Kitchen", "W"), kitchenWin, 0.9), hoodH, hoodD),
    shade("fin", around(plan.edge("Kitchen", "W"), kitchenWin, 0.9), smallSill, hoodD),
    shade("overhang", around(plan.edge("Master bedroom", "E"), masterEast, 0.9), hoodH, hoodD),
    shade("fin", around(plan.edge("Master bedroom", "E"), masterEast, 0.9), smallSill, hoodD),
  ];

  const roofs: Roof[] = [
    { kind: "flat-insulated", poly: rect(-9.5, -4, 9.5, 4), height: H + 0.3, eave: 0.3 },
    { kind: "flat-insulated", poly: rect(-9.5, -4, -6.5, 0.5), height: TOWER + 0.3 },
    { kind: "flat-insulated", poly: rect(-3, -6.4, 3, -4), height: SUN_H + 0.25 },
  ];

  const features: Feature[] = [
    { kind: "thermal-mass-floor", at: [0, -5.2], size: [6, 2.4], label: "Dark stone floor: stores December sun" },
    { kind: "thermal-mass-floor", at: [0, -4 + Math.max(loungeReach, 0.6) / 2], size: [6, Math.max(loungeReach, 0.6)], label: "Dark stone floor where the sun reaches the lounge" },
    { kind: "thermal-mass-floor", at: [-4.75, -4 + decReach / 2], size: [3.5, decReach], label: "Stone floor where winter sun lands" },
    { kind: "thermal-mass-floor", at: [4.625, -4 + decReach / 2], size: [3.25, decReach], label: "Stone floor where winter sun lands" },
    { kind: "thermal-mass-floor", at: [7.875, -4 + decReach / 2], size: [3.25, decReach], label: "Stone floor where winter sun lands" },
    { kind: "tree", at: [-13, -8.5], size: [6, 6], height: 8, label: "Deciduous tree (shisham / mulberry): summer shade, bare in winter" },
  ];

  const airflow: Airflow[] = [
    {
      label: "Summer night: cool air in low on the south, out high on the north",
      season: "summer",
      time: "night",
      path: [[4.6, -6.5, 0.3], [4.6, -4, 0.3], [4.6, -1.5, 0.8], [4.6, 0.8, 1.6], [0, 1.1, 2.0], [-2.75, 2.5, 2.4], [-2.75, 4, 2.75], [-2.75, 5.5, 3.4]],
    },
    {
      label: "Summer night: the stair tower pulls warm air up and out",
      season: "summer",
      time: "night",
      path: [[-4.75, -6, 0.3], [-4.75, -4, 0.3], [-5.5, -2, 1.0], [-8, -1.6, 1.6], [-8, -2.5, 3.6], [-8, -4, 3.95], [-8, -5.5, 4.6]],
    },
    {
      label: "Winter day: sun-warmed air from the sunspace into the lounge",
      season: "winter",
      time: "day",
      path: [[0, -5.6, 0.6], [0, -5.0, 2.2], [0, -4, 2.8], [0, -2.2, 2.7], [0, -0.8, 1.4], [0, -2.0, 0.3], [0, -4, 0.2], [0, -5.6, 0.6]],
    },
  ];

  const glass = glassBy(plan.walls);
  const reasons: Reason[] = [
    {
      part: "orientation",
      title: "Long side faces due south",
      text: `Islamabad needs heat in winter (${climate.heatingDegreeDays} heating degree-days) about as much as cooling in summer (${climate.coolingDegreeDays}), so the 19 x 8 m house runs east-west with its living rooms on the south. The noon sun is low in December (${f1(noonDec)}°), so it shines deep into south glass, and high in June (${f1(noonJune)}°), so a short overhang blocks it.`,
    },
    {
      part: "plan",
      title: "Living rooms south, buffer rooms north and west",
      text: `Lounge, dining and both bedrooms sit on the 4.5 m deep south strip, where the winter sun reaches ${f1(decReach)} m in. Baths, laundry, kitchen and the stair tower line the cold north (2.3 m deep) and the hot west, shielding the main rooms; the north hall is an air lock against January nights of ${f1(climate.coldestMonthMeanMinC)} °C.`,
    },
    {
      part: "shading",
      title: `Overhang (chajja) ${f2(ohD)} m over the south windows`,
      text: `Sized so the noon sun stays off the glass from 1 May (sun ${f1(noonMay)}° high): at June noon (${f1(noonJune)}°) its shadow ends ${juneShadow < 0 ? "below the floor" : `${f1(juneShadow)} m above the floor`}, ${f1(ohH - winSill)} m deep over the whole window. At December noon (${f1(noonDec)}°) it shades only the top ${f2(ohH - decTop)} m and the sun reaches ${f1(decReach)} m across the stone floor.`,
    },
    {
      part: "windows",
      title: "Big glass south, small glass north, almost none west",
      text: `Glass: ${f1(glass.S)} m² facing south (bedrooms, dining, sunspace), ${f1(glass.N)} m² north, ${f1(glass.W)} m² west and ${f1(glass.E)} m² east. The two small east and west windows get box hoods and fins ${f2(hoodD)} m deep, enough to keep the June 4 pm sun (${f1(west4.alt)}° high from ${Math.round(west4.az)}°) off the sill.`,
    },
    {
      part: "plan",
      title: "Glazed sunspace in front of the lounge",
      text: `A 6 x 2.4 m glass room with a ${f2(ssD)} m overhang: at December noon the sun crosses its whole dark stone floor and reaches ${f1(loungeReach)} m into the lounge. Warm air rises through high vents into the lounge and cool air returns through low vents; in summer the glass slides open and the overhang shades it from 1 May (${f1(noonMay)}° sun).`,
    },
    {
      part: "mass",
      title: "Thick insulated walls and a dark stone floor",
      text: `0.4 m outer walls (brick + 50 mm insulation + brick) and dark stone floors where the winter sun lands store the day's heat for the night. The ${f1(climate.summerDailySwingC)} °C daily swing in June (${f1(climate.hottestMonthMeanMaxC)} °C afternoons) is evened out by the same mass in summer.`,
    },
    {
      part: "roof",
      title: "Insulated flat roof, light top",
      text: `In June the sun is ${f1(noonJune)}° high, almost overhead, so the roof takes more sun than any wall: 75 mm of insulation under a light-coloured top keeps that heat out, and keeps winter heat in. The 4.6 m stair tower (mumty) gives roof access and doubles as a night exhaust stack.`,
    },
    {
      part: "ventilation",
      title: "Summer night purge, sealed by day",
      text: `June nights fall to ${f1(climate.hottestMonthMeanMaxC - climate.summerDailySwingC)} °C from ${f1(climate.hottestMonthMeanMaxC)} °C afternoons. After sunset, open the low south vents (0.1-0.45 m) and the high north clerestories and tower vents (2.5-4.3 m): warm air leaves at the top. The evening breeze is light (${f1(climate.summerWindSpeedMs)} m/s, mostly from the north-east), so this stack effect does most of the work; close up by 9 am.`,
    },
    {
      part: "landscape",
      title: "Deciduous tree to the south-west",
      text: `The June afternoon sun comes from the west and north-west (${Math.round(west4.az)}° at 4 pm, only ${f1(west4.alt)}° high), too low for any overhang. A shisham or mulberry tree to the south-west shades that side in summer and drops its leaves in winter, when the December noon sun (${f1(noonDec)}°) is needed.`,
    },
  ];

  return {
    city: "ISB",
    name: "South-facing sun-trap house",
    idea: "A compact east-west house that drinks in the low winter sun through big south windows and a glass sunspace, and shuts it out in summer with overhangs sized from the sun's path.",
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

// ================================================================= Lahore: courtyard house (sehan)

function lahore(): PassiveDesign {
  const climate = CLIMATE.LHR;
  const lat = climate.latitude;
  const H = 3.8; // roof slab top over the rooms
  const PARAPET = 4.4; // outer walls run up into a parapet
  const VAULT_SPRING = 4.2; // lounge walls rise to the vault springing
  const TOWER = 6.2; // stair head (mumty) to the roof terrace
  const VER_H = 3.0; // verandah roof / pergola

  const rooms: Room[] = [
    { name: "Stairs (to roof)", kind: "stairs", poly: rect(-7, 3.5, -4, 7.5), why: "West heat shield; leads up to the roof terrace (barsati) where the family can sleep on summer nights." },
    { name: "Lounge", kind: "living", poly: rect(-4, 3.5, 3, 7.5), why: "North side of the courtyard, facing south into it: shaded by vines in summer, warmed by low sun in winter." },
    { name: "Master bedroom", kind: "bedroom", poly: rect(3, 3.5, 7, 7.5), why: "East side: gets only morning sun, so it has cooled down by bedtime." },
    { name: "Bath 2", kind: "bath", poly: rect(3, 1.5, 7, 3.5), why: "En-suite to the master bedroom; a buffer on the east wall." },
    { name: "Bedroom 2", kind: "bedroom", poly: rect(3, -2, 7, 1.5), why: "East side, opens onto the shaded courtyard verandah; blind outer wall with only a high jaali." },
    { name: "Bedroom 3", kind: "bedroom", poly: rect(3, -6.5, 7, -2), why: "South-east corner, cool by night, door to the verandah." },
    { name: "Entrance (deorhi)", kind: "hall", poly: rect(0, -6.5, 3, -3.5), why: "Traditional entrance lobby: visitors don't see straight into the family courtyard." },
    { name: "Dining", kind: "dining", poly: rect(-4, -6.5, 0, -3.5), why: "Between kitchen and courtyard, opens straight onto the court." },
    { name: "Kitchen", kind: "kitchen", poly: rect(-7, -6.5, -4, -1.5), why: "South-west: cooking heat stays on the hot west side, window onto the courtyard." },
    { name: "Store", kind: "store", poly: rect(-7, -1.5, -4, 1), why: "West heat shield: a room that doesn't mind the afternoon heat." },
    { name: "Bath 1", kind: "bath", poly: rect(-7, 1, -4, 3.5), why: "West heat shield, reached from the verandah." },
    { name: "Verandah", kind: "verandah", poly: [[-4, 2], [1, 2], [1, -3.5], [3, -3.5], [3, 3.5], [-4, 3.5]], why: "Shaded outdoor room round two sides of the court: vine pergola before the lounge, solid roof before the bedrooms." },
    { name: "Courtyard (sehan)", kind: "courtyard", poly: rect(-4, -3.5, 1, 2), why: "Open to the sky: cool night air pools here; fountain and tree keep it cool by day." },
  ];
  const heightOf = (r: Room) => (r.kind === "stairs" ? TOWER : r.kind === "living" ? VAULT_SPRING : H);
  const plan = new Plan(rooms, {
    finish: "brick",
    height: (r, o) => {
      if (!o) return Math.max(heightOf(r), r.kind === "living" ? VAULT_SPRING : PARAPET);
      if (isOpen(o)) return Math.max(heightOf(r), PARAPET);
      return Math.max(heightOf(r), heightOf(o));
    },
    thickness: (_r, o) => (o && !isOpen(o) ? 0.23 : 0.45),
  });

  // --- sun numbers
  const noonJune = sunAt(lat, JUNE, 12).alt;
  const noonDec = sunAt(lat, DECEMBER, 12).alt;
  const noonMay = sunAt(lat, MAY_1, 12).alt;

  // Lounge doors behind the vine pergola get a chajja sized to keep the noon sun off from 1 May.
  const doorHead = 2.4;
  const chajjaH = 2.7;
  const chajjaD = buildUp(depthFor(chajjaH, noonMay));
  const courtDepth = 7; // court south wall (y = -3.5) to lounge front (y = 3.5)
  const decShadowShort = courtDepth - PARAPET / Math.tan(noonDec * DEG); // > 0: court wall shadow stops short of the lounge
  const loungeTop = Math.min(doorHead, chajjaH - dropOf(chajjaD, noonDec));
  const loungeReach = loungeTop / Math.tan(noonDec * DEG);
  const juneChajjaDrop = dropOf(chajjaD, noonJune);
  // The open vine pergola runs the full lounge front; the bedrooms' solid verandah roof (x 1..3, south of
  // y = 2) still shades the east 2 m of the lounge front from the low December sun, so only x -4..1 is sunlit.
  const PERGOLA_D = 1.5;
  const sunlitFront = 5;

  // Bedroom doors face west across the court: 2 m verandah roof above, the court's own 4.4 m west wall 7 m away.
  const verD = 2.0;
  const courtWidth = 7; // x = -4 to x = 3
  const bedDoorHead = 2.1;
  const doorLit = (hour: number) => {
    const p = profileAngle(sunAt(lat, JUNE, hour), 270);
    if (p === null) return false;
    const below = VER_H - dropOf(verD, p); // lit below this (under the verandah roof's shadow line)
    const above = PARAPET - courtWidth * Math.tan(p * DEG); // lit above the court wall's shadow
    return Math.min(bedDoorHead, below) > Math.max(0, above) + 0.3; // a band of sun at least 0.3 m tall
  };
  const sunOnFrom = firstTime(12, 19.5, doorLit);
  const sunOnTo = sunOnFrom === null ? null : firstTime(sunOnFrom, 19.5, (h) => !doorLit(h));
  const sunMinutes = sunOnFrom === null || sunOnTo === null ? 0 : Math.round((sunOnTo - sunOnFrom) * 60);

  // South outer windows: a chajja over the small high windows, full shade at noon from 1 May.
  const southSill = 1.2;
  const southChajjaH = 2.3;
  const southD = buildUp(depthFor(southChajjaH - southSill, noonMay));

  plan
    .on("Entrance (deorhi)", "S", 0.5, "door", 1.2, 0, 2.4)
    .hole([2, -3.5], "door", 1.2, 0, 2.4)
    .door("Entrance (deorhi)", "Dining", 0.5)
    .hole([-2, -3.5], "door", 1.5, 0, 2.4)
    .door("Dining", "Kitchen", 0.5)
    .on("Dining", "S", 0.5, "window", 1.2, southSill, 2.1)
    .on("Kitchen", "S", 0.5, "window", 0.9, 1.5, 2.1)
    .on("Kitchen", "W", 0.6, "jaali", 0.9, 2.2, 3.0)
    .hole([-4, -2.5], "window", 1.2, 0.9, 2.1)
    .door("Kitchen", "Store", 0.5, 0.8)
    .hole([-4, 2.75], "door", 0.8, 0, 2.1)
    .on("Bath 1", "W", 0.5, "jaali", 0.6, 2.4, 3.0)
    .door("Stairs (to roof)", "Lounge", 0.2)
    .on("Stairs (to roof)", "W", 0.5, "jaali", 0.6, 1.8, 2.6)
    .on("Stairs (to roof)", "N", 0.5, "window", 0.6, 1.5, 2.1)
    .hole([-2.5, 3.5], "door", 1.5, 0, doorHead)
    .hole([0, 3.5], "door", 1.5, 0, doorHead)
    .hole([2, 3.5], "door", 1.2, 0, doorHead)
    .on("Lounge", "N", 0.25, "clerestory", 1.5, 3.0, 3.8)
    .on("Lounge", "N", 0.75, "clerestory", 1.5, 3.0, 3.8)
    .door("Master bedroom", "Lounge", 0.3)
    .door("Master bedroom", "Bath 2", 0.3, 0.8)
    .on("Master bedroom", "N", 0.5, "window", 0.9, 1.5, 2.1)
    .on("Master bedroom", "E", 0.5, "jaali", 1.2, 2.4, 3.2)
    .on("Bath 2", "E", 0.5, "jaali", 0.6, 2.4, 3.0)
    .hole([3, 0.5], "door", 0.9, 0, bedDoorHead)
    .hole([3, -1.0], "window", 0.9, 0.9, bedDoorHead)
    .on("Bedroom 2", "E", 0.5, "jaali", 1.2, 2.4, 3.2)
    .hole([3, -2.75], "door", 0.9, 0, bedDoorHead)
    .on("Bedroom 3", "E", 0.5, "jaali", 1.2, 2.4, 3.2)
    .on("Bedroom 3", "S", 0.5, "window", 1.2, southSill, 2.1);

  const shades: Shade[] = [
    shade("chajja", [[-4, 3.5], [3, 3.5]], chajjaH, chajjaD),
    shade("pergola", [[-4, 3.5], [3, 3.5]], VER_H, PERGOLA_D),
    shade("chajja", [[-7, -6.5], [7, -6.5]], southChajjaH, southD),
  ];

  const roofs: Roof[] = [
    { kind: "cool-white", poly: rect(-7, -6.5, -4, 3.5), height: H },
    { kind: "cool-white", poly: rect(-4, -6.5, 3, -3.5), height: H },
    { kind: "cool-white", poly: rect(3, -6.5, 7, 7.5), height: H },
    { kind: "cool-white", poly: rect(-7, 3.5, -4, 7.5), height: TOWER + 0.2 },
    { kind: "vault", poly: rect(-4, 3.5, 3, 7.5), height: VAULT_SPRING + 1.2 },
    { kind: "cool-white", poly: rect(1, -3.5, 3, 2), height: VER_H + 0.25 },
  ];

  const features: Feature[] = [
    { kind: "water", at: [-0.6, -1.9], size: [1.6, 1.6], label: "Fountain (hauz): evaporative cooling" },
    { kind: "tree", at: [-2.4, 0.1], size: [4.5, 4.5], height: 6.5, label: "Shade tree (sukhchain) on the court's west side: its afternoon shadow falls on the bedroom verandah" },
    { kind: "thermal-mass-floor", at: [-1.5, 3.5 + loungeReach / 2], size: [sunlitFront, loungeReach], label: "Brick floor where the winter sun lands" },
  ];

  const airflow: Airflow[] = [
    {
      label: "Summer night: cool air sinks into the courtyard and flows out through the lounge",
      season: "summer",
      time: "night",
      path: [[-0.6, -1.9, 7], [-0.6, -1.9, 1.0], [-1.5, 2.75, 0.8], [-2.25, 5.5, 1.2], [-2.25, 7.0, 3.2], [-2.25, 7.5, 3.4], [-2.25, 9.0, 4.6]],
    },
    {
      label: "Summer night: courtyard air through the bedrooms, out by the high jaali",
      season: "summer",
      time: "night",
      path: [[-0.5, 0, 6.5], [-0.5, 0, 1.0], [2.0, 0.5, 0.8], [5.0, 0.0, 1.4], [6.6, -0.25, 2.8], [7, -0.25, 2.8], [8.5, -0.25, 3.8]],
    },
    {
      label: "Summer day: doors shut; court air cooled by the fountain and tree shade",
      season: "summer",
      time: "day",
      path: [[-2.4, 0.1, 4.5], [-0.6, -1.9, 0.9], [0.5, 0.5, 0.7], [2.0, 2.75, 0.7]],
    },
  ];

  const glass = glassBy(plan.walls);
  const jaaliOuter = plan.walls
    .filter((w) => w.exterior && (Math.abs(w.a[0] - 7) < EPS || Math.abs(w.a[0] + 7) < EPS) && Math.abs(w.a[0] - w.b[0]) < EPS)
    .flatMap((w) => w.openings)
    .reduce((s, o) => s + o.width * (o.head - o.sill), 0);
  const nightMin = climate.hottestMonthMeanMaxC - climate.summerDailySwingC;

  const reasons: Reason[] = [
    {
      part: "orientation",
      title: "Turned inward, around a courtyard",
      text: `June afternoons average ${f1(climate.hottestMonthMeanMaxC)} °C with ${climate.summerHumidityPct}% humidity, and the low afternoon sun comes from the west. So the house faces its own 5 x 5.5 m courtyard (sehan), not the street: the lounge looks south into it (sun ${f1(noonDec)}° high at December noon) and the outer walls stay closed.`,
    },
    {
      part: "plan",
      title: "Bedrooms east, buffer rooms west",
      text: `Bedrooms sit on the east side: their outer wall gets only morning sun and has cooled by bedtime. Stairs, bath, store and kitchen form a 3 m deep heat shield along the west, where the June 4-6 pm sun hits almost square-on. Covered area ${coveredArea(rooms)} m² around the open court.`,
    },
    {
      part: "windows",
      title: "Almost blind outer walls",
      text: `The 14 m east and west outer walls have only ${f1(jaaliOuter)} m² of small high jaali between them, enough to let hot air out under the ceiling but not let the sun in. Glass facing the street: ${f1(glass.S)} m² south, ${f1(glass.N)} m² north; everything else opens onto the courtyard.`,
    },
    {
      part: "shading",
      title: `Vine pergola and a ${f2(chajjaD)} m chajja before the lounge`,
      text: `The chajja keeps the noon sun off the lounge doors from 1 May (${f1(noonMay)}°): at June noon (${f1(noonJune)}°) its shadow falls ${f1(juneChajjaDrop)} m, over the whole ${f1(doorHead)} m door, and grape vines on the open ${f1(PERGOLA_D)} m pergola shade the verandah. In December (${f1(noonDec)}°) the vines are bare: the shadow of the court's ${f1(PARAPET)} m south wall stops ${f1(decShadowShort)} m short of the lounge, the chajja shades only the top ${f2(chajjaH - loungeTop)} m of the doors, and the sun reaches ${f1(loungeReach)} m into the 4 m deep lounge along the west ${f1(sunlitFront)} m of its front (the east 2 m sits behind the bedrooms' verandah roof).`,
    },
    {
      part: "shading",
      title: `${f1(verD)} m verandah before the bedrooms`,
      text: sunMinutes > 0 && sunOnFrom !== null && sunOnTo !== null
        ? `The bedroom doors face west across the court. In June the ${f1(verD)} m roof keeps the sun off them until ${formatHour(sunOnFrom)}, and from ${formatHour(sunOnTo)} the court's own ${f1(PARAPET)} m west wall shades them. For the ${sunMinutes} minutes in between, the tree planted on the court's west side and bamboo blinds (chiks) on the verandah edge take the low sun.`
        : `The bedroom doors face west across the court; in June the ${f1(verD)} m roof and the court's own ${f1(PARAPET)} m west wall keep them in shade all afternoon.`,
    },
    {
      part: "mass",
      title: "0.45 m solid brick walls",
      text: `June days swing ${f1(climate.summerDailySwingC)} °C, from ${f1(nightMin)} °C at night to ${f1(climate.hottestMonthMeanMaxC)} °C. Thick brick soaks up the afternoon heat and gives it back hours later, when the night air can carry it away, so rooms stay near the night temperature through the day.`,
    },
    {
      part: "roof",
      title: "Cool-white roof, brick vault over the lounge, parapet",
      text: `The June sun is ${f1(noonJune)}° high, nearly overhead, so the roof is the hottest surface: a white reflective coat over insulation sends most of it back. The lounge has a brick vault with its own height for hot air to rise into, and a ${f1(PARAPET - H)} m parapet screens the roof terrace where families sleep on summer nights.`,
    },
    {
      part: "ventilation",
      title: "Night flushing, closed by day",
      text: `With nights ${f1(climate.summerDailySwingC)} °C cooler than the afternoon, open up after sunset: cool air sinks into the courtyard, flows through the rooms and leaves by the high clerestories and jaali under the ceiling; the ${f1(climate.summerWindSpeedMs)} m/s south-east evening breeze over the roof helps pull it out. Shut doors and jaali shutters by mid-morning to keep the stored coolness in.`,
    },
    {
      part: "landscape",
      title: "Fountain and tree in the courtyard",
      text: `With ${climate.summerHumidityPct}% June humidity the air is dry enough for evaporation to cool it: a small fountain (hauz) and a shade tree cool the court air that the rooms breathe. The tree shades the court floor at midday, when the ${f1(noonJune)}° sun clears the ${f1(PARAPET)} m walls.`,
    },
  ];

  return {
    city: "LHR",
    name: "Courtyard house (sehan)",
    idea: "A thick-walled house turned inward around a shaded courtyard with a fountain and tree, closed to the hot sun by day and flushed with cool night air.",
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

// ================================================================= Karachi: breeze house

function karachi(): PassiveDesign {
  const climate = CLIMATE.KHI;
  const lat = climate.latitude;
  const wind = climate.summerWindFrom;
  // Local frame: +y points into the wind (windward), +x along the house. Rotating by (wind - 90)° maps +y to
  // the wind bearing, so the long sides face straight into and away from the sea breeze.
  const turn = (wind - 90 + 360) % 360; // 135° for a 225° wind
  const leeward = (wind + 180) % 360;
  const endPlusX = (wind + 90) % 360; // bearing of the local +x end
  const endMinusX = (wind + 270) % 360;
  const H = 3.6; // high ceilings
  const VER = 3.0; // verandah roof
  const VER_D = 2.5;
  const EAVE = 0.5;

  const rooms: Room[] = [
    { name: "Master bedroom", kind: "bedroom", poly: rect(-11, -2.1, -7, 2.1), why: "Breeze straight through: low inlets on the sea side, big outlets and a clerestory on the other." },
    { name: "Bath", kind: "bath", poly: rect(-7, -2.1, -5.2, 2.1), why: "Shared by both bedrooms; high openings on both sides keep it dry in the humidity." },
    { name: "Bedroom 2", kind: "bedroom", poly: rect(-5.2, -2.1, -1.6, 2.1), why: "One room deep, so it has the breeze on both sides." },
    { name: "Lounge", kind: "living", poly: rect(-1.6, -2.1, 3.6, 2.1), why: "Under the wind catcher (mangh): extra breeze pushed down from 6 m up, even on still days." },
    { name: "Kitchen & dining", kind: "kitchen", poly: rect(3.6, -2.1, 7.8, 2.1), why: "Cross-ventilated so cooking heat and steam blow straight out." },
    { name: "Stairs & store", kind: "stairs", poly: rect(7.8, -2.1, 11, 2.1), why: "Buffer on the end that faces the afternoon sun; stairs to the roof terrace." },
    { name: "Guest bath", kind: "bath", poly: rect(7.8, -4.6, 11, -2.1), why: "Tucked under the back verandah at the sunny end, out of every room's airflow." },
    { name: "Front verandah", kind: "verandah", poly: rect(-11, 2.1, 11, 4.6), why: "2.5 m deep on the sea-breeze side: shades the inlets and keeps monsoon rain out of open vents." },
    { name: "Back verandah", kind: "verandah", poly: rect(-11, -4.6, 7.8, -2.1), why: "Shaded gallery linking the rooms (single-loaded plan) and shading the outlets." },
  ];
  const plan = new Plan(rooms, {
    finish: "lime-white",
    height: (r, o) => (r.name === "Guest bath" && (!o || isOpen(o)) ? VER - 0.1 : H),
    thickness: (_r, o) => (o && !isOpen(o) ? 0.12 : 0.2),
  });

  const inlet = (name: string, t: number, w: number) => plan.on(name, "N", t, "vent", w, 0.15, 0.75);
  const clere = (name: string, w: number) => plan.on(name, "S", 0.5, "clerestory", w, VER + 0.3, 3.55);
  inlet("Master bedroom", 0.5, 2.4)
    .on("Master bedroom", "N", 0.5, "jaali", 2.0, 0.9, 2.4)
    .on("Master bedroom", "S", 0.35, "window", 1.8, 0.6, 2.4)
    .on("Master bedroom", "S", 0.8, "door", 0.9, 0, 2.4)
    .on("Master bedroom", "W", 0.5, "window", 0.9, 1.2, 2.1);
  clere("Master bedroom", 3.0);
  plan
    .on("Bath", "N", 0.5, "jaali", 0.9, 1.8, 2.4)
    .on("Bath", "S", 0.5, "door", 0.8, 0, 2.1)
    .door("Master bedroom", "Bath", 0.5, 0.8);
  clere("Bath", 1.2);
  inlet("Bedroom 2", 0.5, 2.2)
    .on("Bedroom 2", "N", 0.5, "jaali", 1.8, 0.9, 2.4)
    .on("Bedroom 2", "S", 0.35, "window", 1.5, 0.6, 2.4)
    .on("Bedroom 2", "S", 0.8, "door", 0.9, 0, 2.4);
  clere("Bedroom 2", 2.6);
  plan
    .on("Lounge", "N", 0.5, "door", 1.5, 0, 2.4)
    .on("Lounge", "N", 0.17, "vent", 1.2, 0.15, 0.75)
    .on("Lounge", "N", 0.17, "jaali", 1.2, 0.9, 2.4)
    .on("Lounge", "N", 0.83, "vent", 1.2, 0.15, 0.75)
    .on("Lounge", "N", 0.83, "jaali", 1.2, 0.9, 2.4)
    .on("Lounge", "S", 0.5, "door", 1.5, 0, 2.4)
    .on("Lounge", "S", 0.17, "window", 1.2, 0.6, 2.4)
    .on("Lounge", "S", 0.83, "window", 1.2, 0.6, 2.4)
    .door("Lounge", "Kitchen & dining", 0.5, 1.2, 2.4);
  clere("Lounge", 4.0);
  inlet("Kitchen & dining", 0.3, 1.8)
    .on("Kitchen & dining", "N", 0.3, "jaali", 1.8, 0.9, 2.4)
    .on("Kitchen & dining", "N", 0.8, "jaali", 0.8, 1.0, 2.1)
    .on("Kitchen & dining", "S", 0.35, "window", 1.6, 0.9, 2.1)
    .on("Kitchen & dining", "S", 0.8, "door", 0.9, 0, 2.4)
    .door("Kitchen & dining", "Stairs & store", 0.5);
  clere("Kitchen & dining", 3.0);
  plan
    .on("Stairs & store", "N", 0.5, "door", 0.9, 0, 2.4)
    .on("Stairs & store", "E", 0.7, "window", 0.6, 1.5, 2.1)
    .on("Guest bath", "E", 0.5, "jaali", 0.6, 1.8, 2.4)
    .door("Guest bath", "Back verandah", 0.5, 0.8);

  // --- shading by the verandahs (roof at 3.0 m, 2.5 m deep + 0.5 m eave)
  const shadeDepth = VER_D + EAVE;
  const reachesFloor = (s: Sun, facing: number, z: number) => {
    const p = profileAngle(s, facing);
    return p !== null && VER - dropOf(shadeDepth, p) > z;
  };
  const inletSill = 0.15;
  const windwardSunFrom = firstTime(12, 19.5, (h) => reachesFloor(sunAt(lat, JUNE, h), wind, inletSill));
  const leewardSunUntil = firstTime(12, 5, (h) => reachesFloor(sunAt(lat, JUNE, h), leeward, 0.6));
  const dec3 = sunAt(lat, DECEMBER, 15);
  const dec3Profile = profileAngle(dec3, wind);
  const decLit = dec3Profile === null ? 0 : Math.max(0, VER - dropOf(shadeDepth, dec3Profile));

  const noonJune = sunAt(lat, JUNE, 12).alt;

  // --- openings: inlets vs outlets on the long walls
  let inletArea = 0;
  let outletArea = 0;
  for (const w of plan.walls) {
    if (!w.exterior || Math.abs(w.a[1] - w.b[1]) > EPS) continue;
    for (const o of w.openings) {
      const a = o.width * (o.head - o.sill);
      if (w.a[1] > 0) inletArea += a;
      else outletArea += a;
    }
  }
  const windPressure = 0.5 * 1.2 * climate.summerWindSpeedMs ** 2;

  const shades: Shade[] = [];
  const roofs: Roof[] = [
    { kind: "cool-white", poly: rect(-11, -2.1, 11, 2.1), height: H + 0.3 },
    { kind: "cool-white", poly: rect(-11, 2.1, 11, 4.6), height: VER + 0.25, eave: EAVE },
    { kind: "cool-white", poly: rect(-11, -4.6, 11, -2.1), height: VER + 0.25, eave: EAVE },
  ];
  const features: Feature[] = [
    { kind: "windcatcher", at: [1.0, 1.2], size: [1.6, 1.0], height: 6.2, facing: wind, label: `Wind catcher (mangh) facing ${Math.round(wind)}°, into the sea breeze` },
    { kind: "palm", at: [-7, 9], height: 9, label: "Palm: tall bare trunk, crown above the breeze" },
    { kind: "palm", at: [5, 9.5], height: 9, label: "Palm: tall bare trunk, crown above the breeze" },
    { kind: "tree", at: [14.5, -1.5], size: [5, 5], height: 7, label: "Neem tree shading the sunny end wall" },
  ];
  const through = (x: number, z0: number): [number, number, number][] => [
    [x, 8, z0],
    [x, 4.6, 0.6],
    [x, 2.1, 0.45],
    [x, 0, 1.4],
    [x, -2.1, 3.3],
    [x, -4.6, 3.6],
    [x, -8, 4.2],
  ];
  const airflow: Airflow[] = [
    { label: "Sea breeze through the master bedroom", season: "all", time: "all", path: through(-9, 1.0) },
    { label: "Sea breeze through bedroom 2", season: "all", time: "all", path: through(-3.4, 1.0) },
    { label: "Sea breeze through the kitchen", season: "all", time: "all", path: through(5.7, 1.0) },
    {
      label: "Wind catcher pushes breeze down into the lounge",
      season: "all",
      time: "all",
      path: [[1.0, 5, 7.2], [1.0, 1.7, 6.0], [1.0, 1.2, 4.6], [1.0, 1.0, 1.6], [1.0, -1.0, 1.4], [1.0, -2.1, 1.8], [1.0, -4.6, 2.4], [1.0, -8, 3.4]],
    },
  ];

  const nightMin = climate.hottestMonthMeanMaxC - climate.summerDailySwingC;
  const reasons: Reason[] = [
    {
      part: "orientation",
      title: `Long side square to the ${Math.round(wind)}° sea breeze`,
      text: `On summer evenings ${Math.round(SUMMER_WIND_SHARE.KHI * 100)}% of the wind blows from the south-west (${Math.round(wind)}°) at ${f1(climate.summerWindSpeedMs)} m/s. The 22 m long house is turned so its long sides face ${Math.round(wind)}° and ${Math.round(leeward)}°, straight into and away from that breeze; the short ends face ${Math.round(endPlusX)}° and ${Math.round(endMinusX)}°.`,
    },
    {
      part: "plan",
      title: "One room deep, every room cross-ventilated",
      text: `Rooms are only 4.2 m deep and strung in a line, reached by the back verandah (single-loaded), so each has openings on both the windward and the leeward wall. Stairs and the guest bath sit at the ${Math.round(endPlusX)}° end that takes the afternoon sun. Covered area ${coveredArea(rooms)} m², half of it verandah.`,
    },
    {
      part: "windows",
      title: "Low inlets, bigger outlets, louvres not glass",
      text: `Windward side: low vents (0.15-0.75 m, where you sit and sleep) and louvred jaali, ${f1(inletArea)} m² in all. Leeward side: ${f1(outletArea)} m² of louvred windows, doors and clerestories (${f1(VER + 0.3)}-3.55 m, above the verandah roof), so air speeds up through the rooms and hot air leaves at the top. With ${climate.summerHumidityPct}% humidity, moving air is what makes you feel cooler.`,
    },
    {
      part: "shading",
      title: `${f1(VER_D)} m verandahs on both long sides`,
      text: `The June sun is ${f1(noonJune)}° high at noon, almost overhead. With the ${f1(VER_D)} m verandahs and ${f1(EAVE)} m eaves, the sea-side wall stays in shade until ${windwardSunFrom === null ? "sunset" : formatHour(windwardSunFrom)} and the back wall ${leewardSunUntil === null ? "stays in shade all day" : `gets only the low morning sun, until ${formatHour(leewardSunUntil)}`}. In December the low 3 pm sun (${f1(dec3.alt)}°) reaches ${f1(decLit)} m up the front wall, welcome when nights drop to ${f1(climate.coldestMonthMeanMinC)} °C.`,
    },
    {
      part: "mass",
      title: "Light, thin, white walls",
      text: `June nights only fall to ${f1(nightMin)} °C (a ${f1(climate.summerDailySwingC)} °C swing), so heavy walls would store the day's heat and give it back in the bedrooms at night with no cool air to flush it. 0.2 m light-weight insulated block with a lime-white finish cools down as soon as the sun goes.`,
    },
    {
      part: "roof",
      title: "Cool-white insulated roof, 3.6 m ceilings",
      text: `With the sun ${f1(noonJune)}° high the roof gets the most heat: a reflective white coat over insulation keeps it out. 3.6 m high ceilings let warm, humid air collect above head height and leave through the clerestories; the ${f1(EAVE)} m eaves throw monsoon rain clear of the walls. Karachi needs almost no heating (${climate.heatingDegreeDays} heating degree-days against ${climate.coolingDegreeDays} cooling).`,
    },
    {
      part: "ventilation",
      title: "Wind catcher (mangh) over the lounge",
      text: `A tower mouth 6.2 m up faces ${Math.round(wind)}° and catches the ${f1(climate.summerWindSpeedMs)} m/s breeze above the garden walls (about ${Math.round(windPressure)} Pa of wind pressure) and pushes it down into the lounge, as on old Hyderabad and Karachi houses. It keeps air moving even when the street-level breeze is blocked.`,
    },
    {
      part: "landscape",
      title: "Palms in front, shade tree at the sunny end",
      text: `On the windward side only palms: their tall bare trunks let the ${Math.round(wind)}° breeze through under a high crown. A neem tree shades the ${Math.round(endPlusX)}° end wall from the low June evening sun.`,
    },
  ];

  const design: PassiveDesign = {
    city: "KHI",
    name: "Breeze house",
    idea: "A long, one-room-deep house turned square to the south-west sea breeze, with deep verandahs, louvres and a wind catcher so every room is cooled by moving air.",
    climate,
    mainFacing: wind,
    area: coveredArea(rooms),
    walls: plan.walls,
    rooms,
    shades,
    roofs,
    features,
    airflow,
    reasons,
  };
  return rotate(design, turn);
}

export const DESIGNS: Record<DesignCity, PassiveDesign> = {
  ISB: islamabad(),
  LHR: lahore(),
  QTA: quetta(),
  MUX: multan(),
  KHI: karachi(),
};
