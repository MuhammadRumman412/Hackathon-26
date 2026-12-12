// Where a visitor can stand and walk inside a PassiveDesign: one standing spot per room, the doors and
// open sides that join rooms, the way in from outside, and the strips furniture must keep clear.
// Plan coordinates as in passive/types.ts: metres, x = east, y = north.
import { centroid, pointInPolygon } from "../passive/build";
import type { PassiveDesign, Pt, Room, Wall } from "../passive/types";

/** A walking strip from a to b (a circle when a = b), radius r, that furniture must not block. */
export interface Clearance {
  a: Pt;
  b: Pt;
  r: number;
}

/**
 * A way between two rooms: through a door or an open side. `via` runs from room a's side to room b's.
 * `nearA` / `nearB`: extra turning points between a room's spot and the door, where a straight walk would
 * clip an inside corner (L-shaped rooms); `nearA` runs from a's spot to `via`, `nearB` from `via` to b's.
 */
export interface NavLink {
  a: number;
  b: number;
  via: Pt[];
  nearA: Pt[];
  nearB: Pt[];
}

/** The way in: from a point outside, through the front door (or an open verandah side), to the room's spot. */
export interface Entry {
  room: number;
  /** Outside point first, the room's standing spot last. */
  path: Pt[];
  /** Unit vector pointing out of the house at the way in. */
  outward: Pt;
}

export interface Nav {
  /** Standing spot per room, same order as design.rooms. */
  spots: Pt[];
  links: NavLink[];
  entry: Entry | null;
  clear: Clearance[];
}

const EPS = 1e-6;
/** How far either side of a door the path runs straight, so the walk passes through it square-on. */
const APPROACH = 0.6;
const SPOT_CLEAR = 0.5;
const WALK_CLEAR = 0.45;
const DOOR_CLEAR = 0.8;

const add = (p: Pt, v: Pt, k = 1): Pt => [p[0] + v[0] * k, p[1] + v[1] * k];

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** Index of the room containing p, or -1 outdoors. */
export function roomAt(design: PassiveDesign, p: Pt): number {
  return design.rooms.findIndex((r) => pointInPolygon(p, r.poly));
}

/** Things on the floor nobody should stand in: pools, tree trunks. */
function obstacles(design: PassiveDesign): Clearance[] {
  const out: Clearance[] = [];
  for (const ft of design.features) {
    if (ft.kind === "water") {
      const [w, d] = ft.size ?? [2, 2];
      out.push({ a: ft.at, b: ft.at, r: Math.hypot(w, d) / 2 + 0.4 });
    } else if (ft.kind === "tree" || ft.kind === "palm") {
      out.push({ a: ft.at, b: ft.at, r: 0.6 });
    }
  }
  return out;
}

/** The point of a room farthest from its walls (and from pools or trees), leaning towards the centre. */
function spotOf(room: Room, avoid: Clearance[]): Pt {
  const xs = room.poly.map((p) => p[0]);
  const ys = room.poly.map((p) => p[1]);
  const c = centroid(room.poly);
  let best: Pt = c;
  let bestScore = -Infinity;
  const step = 0.2;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
      const p: Pt = [x, y];
      if (!pointInPolygon(p, room.poly)) continue;
      let edge = Infinity;
      room.poly.forEach((a, i) => (edge = Math.min(edge, distToSegment(p, a, room.poly[(i + 1) % room.poly.length]))));
      let free = Infinity;
      for (const o of avoid) free = Math.min(free, distToSegment(p, o.a, o.b) - o.r);
      // Walls matter up to ~1.2 m away; past that, closer to the middle wins.
      const score = Math.min(edge, 1.2) + Math.min(free, 0) * 4 - 0.08 * Math.hypot(x - c[0], y - c[1]);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
  }
  return best;
}

function wallCovers(walls: Wall[], p: Pt): boolean {
  return walls.some((w) => distToSegment(p, w.a, w.b) < 0.05);
}

/** A spot a step inside a room from the door you come in by, so the middle of the room stays free for furniture. */
function justInside(room: Room, door: Pt, inward: Pt, avoid: Clearance[]): Pt | null {
  for (const depth of [1.3, 1.05, 0.85]) {
    const p = add(door, inward, depth);
    if (!pointInPolygon(p, room.poly)) continue;
    let edge = Infinity;
    room.poly.forEach((a, i) => (edge = Math.min(edge, distToSegment(p, a, room.poly[(i + 1) % room.poly.length]))));
    if (edge < 0.45) continue;
    if (avoid.some((o) => distToSegment(p, o.a, o.b) < o.r)) continue;
    return p;
  }
  return null;
}

/** Stretches of room i's edges that touch room j (collinear, running the other way). */
function sharedSpans(a: Room, b: Room): { p: Pt; q: Pt; n: Pt }[] {
  const out: { p: Pt; q: Pt; n: Pt }[] = [];
  a.poly.forEach((p, k) => {
    const q = a.poly[(k + 1) % a.poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < EPS) return;
    const u: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const along = (x: Pt) => (x[0] - p[0]) * u[0] + (x[1] - p[1]) * u[1];
    const off = (x: Pt) => Math.abs((x[0] - p[0]) * u[1] - (x[1] - p[1]) * u[0]);
    b.poly.forEach((r, m) => {
      const s = b.poly[(m + 1) % b.poly.length];
      if (off(r) > 1e-4 || off(s) > 1e-4) return;
      if ((s[0] - r[0]) * u[0] + (s[1] - r[1]) * u[1] >= 0) return;
      const t0 = Math.max(0, along(s));
      const t1 = Math.min(len, along(r));
      // Outward normal of a counter-clockwise edge: to the right of p→q, pointing from a into b.
      if (t1 - t0 > 0.5) out.push({ p: add(p, u, t0), q: add(p, u, t1), n: [u[1], -u[0]] });
    });
  });
  return out;
}

/** Free (unshared) stretches of a room's edges, with their outward normals. */
function freeSpans(design: PassiveDesign, i: number): { p: Pt; q: Pt; n: Pt }[] {
  const room = design.rooms[i];
  const out: { p: Pt; q: Pt; n: Pt }[] = [];
  room.poly.forEach((p, k) => {
    const q = room.poly[(k + 1) % room.poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1) return;
    const u: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const n: Pt = [u[1], -u[0]];
    // Walk the edge in 0.25 m steps; keep runs whose outside is outdoors and has no wall.
    let runStart = -1;
    const steps = Math.floor(len / 0.25);
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * len;
      const at = add(p, u, t);
      const open = roomAt(design, add(at, n, 0.3)) < 0 && !wallCovers(design.walls, at);
      if (open && runStart < 0) runStart = t;
      if ((!open || s === steps) && runStart >= 0) {
        const end = open ? t : t - len / steps;
        if (end - runStart > 1) out.push({ p: add(p, u, runStart), q: add(p, u, end), n });
        runStart = -1;
      }
    }
  });
  return out;
}

/** The bearing (degrees clockwise from north) a plan vector points along. */
export function bearingOf(v: Pt): number {
  return ((Math.atan2(v[0], v[1]) * 180) / Math.PI + 360) % 360;
}

/** Eye height the view helpers look at: doors spanning it are walked through, windows looked through. */
const EYE_LEVEL = 1.55;
/** A view out of a window counts for this much past the glass: rooms through doors beat the garden. */
const WINDOW_BONUS = 1.5;

/** How far you can see into the house from p along a heading (radians clockwise from north), up to `max` m. */
export function viewDepth(design: PassiveDesign, p: Pt, heading: number, max = 15): number {
  const d: Pt = [Math.sin(heading), Math.cos(heading)];
  let best = max;
  for (const w of design.walls) {
    const e: Pt = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < EPS) continue;
    const ax = w.a[0] - p[0];
    const ay = w.a[1] - p[1];
    const t = (ax * e[1] - ay * e[0]) / den; // along the ray
    const s = (ax * d[1] - ay * d[0]) / den; // 0..1 along the wall
    if (t <= 0.05 || t >= best || s < 0 || s > 1) continue;
    const at = s * Math.hypot(e[0], e[1]);
    const gap = w.openings.find((o) => Math.abs(at - o.at) < o.width / 2 && o.sill < EYE_LEVEL && o.head > EYE_LEVEL);
    if (!gap) best = t;
    else if (gap.kind !== "door" || w.exterior) best = Math.min(best, t + WINDOW_BONUS);
  }
  return best;
}

/** The heading from p with the longest view (through doors and windows), for facing into a room on arrival. */
export function bestHeading(design: PassiveDesign, p: Pt): number {
  let best = 0;
  let depth = -1;
  for (let i = 0; i < 48; i++) {
    const h = (i / 48) * Math.PI * 2;
    const v = viewDepth(design, p, h);
    if (v > depth + 1e-3) {
      depth = v;
      best = h;
    }
  }
  return best;
}

export function buildNav(design: PassiveDesign): Nav {
  const avoid = obstacles(design);
  const links: NavLink[] = [];
  const outdoor: { room: number; door: Pt; n: Pt }[] = [];

  // Doors: whichever rooms lie either side of each door's centre.
  for (const w of design.walls) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (len < EPS) continue;
    const u: Pt = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const n: Pt = [u[1], -u[0]];
    for (const o of w.openings) {
      if (o.kind !== "door") continue;
      const c = add(w.a, u, o.at);
      const plus = roomAt(design, add(c, n, w.thickness / 2 + 0.15));
      const minus = roomAt(design, add(c, n, -(w.thickness / 2 + 0.15)));
      if (plus === minus) continue;
      if (plus >= 0 && minus >= 0) {
        links.push({ a: minus, b: plus, via: [add(c, n, -APPROACH), c, add(c, n, APPROACH)], nearA: [], nearB: [] });
      } else {
        const room = plus >= 0 ? plus : minus;
        outdoor.push({ room, door: c, n: plus >= 0 ? [-n[0], -n[1]] : n });
      }
    }
  }

  // Open sides: rooms that touch with no wall between them (open plan, verandah onto courtyard).
  design.rooms.forEach((ra, i) => {
    design.rooms.forEach((rb, j) => {
      if (j <= i) return;
      for (const s of sharedSpans(ra, rb)) {
        const mid: Pt = [(s.p[0] + s.q[0]) / 2, (s.p[1] + s.q[1]) / 2];
        if (wallCovers(design.walls, mid)) continue;
        links.push({ a: i, b: j, via: [add(mid, s.n, -APPROACH), mid, add(mid, s.n, APPROACH)], nearA: [], nearB: [] });
      }
    });
  });

  // Ways in from outside: outdoor doors, then the open sides of verandahs and courtyards.
  for (const [i, r] of design.rooms.entries()) {
    if (r.kind !== "verandah" && r.kind !== "courtyard") continue;
    for (const s of freeSpans(design, i)) {
      outdoor.push({ room: i, door: [(s.p[0] + s.q[0]) / 2, (s.p[1] + s.q[1]) / 2], n: s.n });
    }
  }
  // Prefer the way in on the main (sunny, front) side, where the outside view starts.
  const front = (n: Pt) => Math.cos(((bearingOf(n) - design.mainFacing) * Math.PI) / 180);
  const way = outdoor.sort((p, q) => front(q.n) - front(p.n))[0];

  // Each room's spot: a step inside the door you first reach it by from the way in (breadth-first),
  // falling back to the point farthest from its walls.
  const firstDoor = new Map<number, { door: Pt; inward: Pt }>();
  if (way) {
    firstDoor.set(way.room, { door: way.door, inward: [-way.n[0], -way.n[1]] });
    const queue = [way.room];
    while (queue.length) {
      const r = queue.shift()!;
      for (const l of links) {
        const next = l.a === r ? l.b : l.b === r ? l.a : -1;
        if (next < 0 || firstDoor.has(next)) continue;
        const [, door, far] = l.a === r ? l.via : [...l.via].reverse();
        const d = Math.hypot(far[0] - door[0], far[1] - door[1]) || 1;
        firstDoor.set(next, { door, inward: [(far[0] - door[0]) / d, (far[1] - door[1]) / d] });
        queue.push(next);
      }
    }
  }
  const spots = design.rooms.map((r, i) => {
    const f = firstDoor.get(i);
    return (f && justInside(r, f.door, f.inward, avoid)) ?? spotOf(r, avoid);
  });

  for (const l of links) {
    l.nearA = detour(design.rooms[l.a], spots[l.a], l.via[0]);
    l.nearB = detour(design.rooms[l.b], l.via[l.via.length - 1], spots[l.b]);
  }

  const inside = way ? add(way.door, way.n, -APPROACH) : null;
  const entry: Entry | null =
    way && inside
      ? {
          room: way.room,
          path: [
            add(way.door, way.n, 6),
            add(way.door, way.n, APPROACH + 0.4),
            way.door,
            inside,
            ...detour(design.rooms[way.room], inside, spots[way.room]),
            spots[way.room],
          ],
          outward: way.n,
        }
      : null;

  const clear: Clearance[] = spots.map((p) => ({ a: p, b: p, r: SPOT_CLEAR }));
  const strip = (pts: Pt[]) => {
    for (let i = 0; i + 1 < pts.length; i++) clear.push({ a: pts[i], b: pts[i + 1], r: WALK_CLEAR });
  };
  for (const l of links) {
    strip([spots[l.a], ...l.nearA, ...l.via, ...l.nearB, spots[l.b]]);
    clear.push({ a: l.via[1], b: l.via[1], r: DOOR_CLEAR });
  }
  for (const o of outdoor) {
    clear.push({ a: o.door, b: o.door, r: DOOR_CLEAR });
    const step = add(o.door, o.n, -APPROACH);
    strip([step, ...detour(design.rooms[o.room], step, spots[o.room]), spots[o.room]]);
  }
  return { spots, links, entry, clear: clear.concat(avoid) };
}

/**
 * Waypoints from room `from` to room `to` (excluding the start spot), through doors and open sides,
 * passing each room's spot on the way. Empty when unreachable.
 */
export function route(nav: Nav, from: number, to: number): Pt[] {
  if (from === to) return [];
  const prev = new Map<number, { room: number; link: NavLink }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const r = queue.shift()!;
    if (r === to) break;
    for (const l of nav.links) {
      const next = l.a === r ? l.b : l.b === r ? l.a : -1;
      if (next < 0 || seen.has(next)) continue;
      seen.add(next);
      prev.set(next, { room: r, link: l });
      queue.push(next);
    }
  }
  if (!prev.has(to)) return [];
  const legs: Pt[][] = [];
  for (let r = to; r !== from; ) {
    const step = prev.get(r)!;
    const l = step.link;
    const leg = [...l.nearA, ...l.via, ...l.nearB];
    legs.unshift([...(l.a === step.room ? leg : leg.reverse()), nav.spots[r]]);
    r = step.room;
  }
  return legs.flat();
}

/** How far a walk inside a room keeps from its walls (centre lines), where the room allows it. */
const LEG_CLEAR = 0.4;
/** Where an L-shaped room turns its corner: this far off both walls of the inside corner. */
const CORNER_INSET = 0.55;

function edgeDistance(room: Room, p: Pt): number {
  let d = Infinity;
  room.poly.forEach((a, i) => (d = Math.min(d, distToSegment(p, a, room.poly[(i + 1) % room.poly.length]))));
  return d;
}

/** A straight walk from a to b stays inside the room and off its walls (as far as its ends do). */
function legClear(room: Room, a: Pt, b: Pt): boolean {
  const need = Math.min(LEG_CLEAR, edgeDistance(room, a), edgeDistance(room, b)) - 1e-6;
  const steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
  for (let i = 1; i < steps; i++) {
    const p: Pt = [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps];
    if (!pointInPolygon(p, room.poly) || edgeDistance(room, p) < need) return false;
  }
  return true;
}

/** Unit normal to the left of p→q: into the room for a counter-clockwise outline. */
function leftNormal(p: Pt, q: Pt): Pt {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
}

/**
 * Turning points for walking from a to b inside one room: none when the straight line is clear, else the
 * shortest way round one of the room's inside corners (an L-shaped hall).
 */
function detour(room: Room, a: Pt, b: Pt): Pt[] {
  if (legClear(room, a, b)) return [];
  const n = room.poly.length;
  let best: Pt | null = null;
  let length = Infinity;
  for (let i = 0; i < n; i++) {
    const prev = room.poly[(i - 1 + n) % n];
    const v = room.poly[i];
    const next = room.poly[(i + 1) % n];
    // Counter-clockwise outline: an inside (reflex) corner turns right.
    if ((v[0] - prev[0]) * (next[1] - v[1]) - (v[1] - prev[1]) * (next[0] - v[0]) >= 0) continue;
    const n1 = leftNormal(prev, v);
    const n2 = leftNormal(v, next);
    const c: Pt = [v[0] + (n1[0] + n2[0]) * CORNER_INSET, v[1] + (n1[1] + n2[1]) * CORNER_INSET];
    if (!pointInPolygon(c, room.poly) || !legClear(room, a, c) || !legClear(room, c, b)) continue;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]);
    if (len < length) {
      length = len;
      best = c;
    }
  }
  return best ? [best] : [];
}
