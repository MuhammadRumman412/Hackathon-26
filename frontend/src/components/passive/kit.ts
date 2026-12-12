// The toolkit every city's passive house is built with (designs.ts, quetta.ts, multan.ts): room outlines
// tile the plan, walls are derived from the room edges (shared edge = interior wall, free edge = exterior
// wall), openings are placed on those walls by point, and shade depths come from the sun (sun.ts).
import { DAY_OF_YEAR, solarPosition } from "../house3d/sun";
import type { OpeningKind, PassiveDesign, Pt, Room, RoomKind, Shade, Wall } from "./types";

export const DEG = Math.PI / 180;
export const EPS = 1e-6;
/** 1 May: the start of the hot season in all three cities; south shades are sized to cover the glass from here. */
export const MAY_1 = 121;
export const JUNE = DAY_OF_YEAR.june;
export const DECEMBER = DAY_OF_YEAR.december;

export const f1 = (n: number) => n.toFixed(1);
export const f2 = (n: number) => n.toFixed(2);
/** Round a shade depth up to the next 5 cm, as it would be built. */
export const buildUp = (n: number) => Math.ceil(n * 20 - 1e-9) / 20;

export function rect(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function polyArea(poly: Pt[]): number {
  let a = 0;
  poly.forEach(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  });
  return a / 2;
}

// ---------------------------------------------------------------- sun geometry (degrees)

export interface Sun {
  alt: number;
  az: number;
}

export function sunAt(lat: number, day: number, hour: number): Sun {
  const s = solarPosition(lat, day, hour);
  return { alt: s.altitude / DEG, az: s.azimuth / DEG };
}

/**
 * Vertical shadow (profile) angle of the sun on a wall whose outward side faces `facing` (bearing, degrees):
 * the angle a horizontal shade must cut. Null when the sun is down or behind the wall.
 */
export function profileAngle(s: Sun, facing: number): number | null {
  if (s.alt <= 0) return null;
  const hsa = ((s.az - facing + 540) % 360) - 180;
  if (Math.abs(hsa) >= 89.5) return null;
  return Math.atan(Math.tan(s.alt * DEG) / Math.cos(hsa * DEG)) / DEG;
}

/** How far the shadow of a horizontal shade `depth` deep falls down the wall for a profile angle. */
export const dropOf = (depth: number, profile: number) => depth * Math.tan(profile * DEG);
/** Shade depth whose shadow falls `drop` metres down the wall for a profile angle. */
export const depthFor = (drop: number, profile: number) => drop / Math.tan(profile * DEG);

/** First time scanning from `from` towards `to` (solar hours, 5-minute steps, either direction) at which `test` holds, or null. */
export function firstTime(from: number, to: number, test: (hour: number) => boolean): number | null {
  const step = from <= to ? 5 / 60 : -5 / 60;
  const steps = Math.floor(Math.abs(to - from) / Math.abs(step) + 1e-9);
  for (let i = 0; i <= steps; i++) {
    if (test(from + i * step)) return from + i * step;
  }
  return null;
}

// ---------------------------------------------------------------- walls from rooms

export const OPEN_KINDS: RoomKind[] = ["verandah", "courtyard"];
export const isOpen = (r: Room) => OPEN_KINDS.includes(r.kind);

export interface WallRules {
  /** Thickness of the wall between `room` and `other` (null = outside). */
  thickness: (room: Room, other: Room | null) => number;
  height: (room: Room, other: Room | null) => number;
  finish: Wall["finish"];
  /** Room pairs with no wall between them (open plan). */
  open?: [string, string][];
}

export interface Span {
  t0: number;
  t1: number;
  j: number;
}

/** Collinear, opposite-direction overlaps of edge p→q with other rooms' edges, plus the free gaps (j = -1). */
export function edgeSpans(rooms: Room[], i: number, p: Pt, q: Pt): Span[] {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const u: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  const along = (x: Pt) => (x[0] - p[0]) * u[0] + (x[1] - p[1]) * u[1];
  const off = (x: Pt) => Math.abs((x[0] - p[0]) * u[1] - (x[1] - p[1]) * u[0]);
  const shared: Span[] = [];
  rooms.forEach((other, j) => {
    if (j === i) return;
    other.poly.forEach((r, k) => {
      const s = other.poly[(k + 1) % other.poly.length];
      if (off(r) > EPS || off(s) > EPS) return;
      if ((s[0] - r[0]) * u[0] + (s[1] - r[1]) * u[1] >= 0) return;
      const t0 = Math.max(0, along(s));
      const t1 = Math.min(len, along(r));
      if (t1 - t0 > EPS) shared.push({ t0, t1, j });
    });
  });
  shared.sort((a, b) => a.t0 - b.t0);
  const all: Span[] = [];
  let t = 0;
  for (const s of shared) {
    if (s.t0 > t + EPS) all.push({ t0: t, t1: s.t0, j: -1 });
    all.push(s);
    t = Math.max(t, s.t1);
  }
  if (len > t + EPS) all.push({ t0: t, t1: len, j: -1 });
  return all;
}

export function buildWalls(rooms: Room[], rules: WallRules): Wall[] {
  const noWall = (x: Room, y: Room) =>
    rules.open?.some(([p, q]) => (p === x.name && q === y.name) || (p === y.name && q === x.name)) ?? false;
  const raw: Wall[] = [];
  rooms.forEach((room, i) => {
    if (isOpen(room)) return; // open rooms never own walls; their neighbours build the walls facing them
    room.poly.forEach((p, k) => {
      const q = room.poly[(k + 1) % room.poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const at = (t: number): Pt => [p[0] + ((q[0] - p[0]) * t) / len, p[1] + ((q[1] - p[1]) * t) / len];
      for (const { t0, t1, j } of edgeSpans(rooms, i, p, q)) {
        const other = j < 0 ? null : rooms[j];
        const exterior = !other || isOpen(other);
        if (other && !exterior && (j < i || noWall(room, other))) continue; // interior walls once
        let a = at(t0);
        let b = at(t1);
        // Interior walls get a canonical direction so collinear pieces merge.
        if (!exterior && (a[0] > b[0] + EPS || (Math.abs(a[0] - b[0]) < EPS && a[1] > b[1]))) [a, b] = [b, a];
        raw.push({
          a,
          b,
          height: rules.height(room, other),
          thickness: rules.thickness(room, other),
          exterior,
          finish: rules.finish,
          openings: [],
        });
      }
    });
  });
  return mergeWalls(raw);
}

/** Join walls that continue each other in a straight line with the same build-up. */
export function mergeWalls(walls: Wall[]): Wall[] {
  const out = walls.slice();
  const same = (x: Wall, y: Wall) =>
    x.height === y.height && x.thickness === y.thickness && x.exterior === y.exterior && x.finish === y.finish;
  for (let merged = true; merged; ) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = 0; j < out.length && !merged; j++) {
        const x = out[i];
        const y = out[j];
        if (i === j || !same(x, y)) continue;
        if (Math.abs(x.b[0] - y.a[0]) > EPS || Math.abs(x.b[1] - y.a[1]) > EPS) continue;
        const cross = (x.b[0] - x.a[0]) * (y.b[1] - y.a[1]) - (x.b[1] - x.a[1]) * (y.b[0] - y.a[0]);
        const dot = (x.b[0] - x.a[0]) * (y.b[0] - y.a[0]) + (x.b[1] - x.a[1]) * (y.b[1] - y.a[1]);
        if (Math.abs(cross) > EPS || dot <= 0) continue;
        out[i] = { ...x, b: y.b };
        out.splice(j, 1);
        merged = true;
      }
    }
  }
  return out;
}

export type Side = "N" | "S" | "E" | "W";

/** Rooms + walls with helpers to cut openings by position. Plan sides are in the builder's own frame. */
export class Plan {
  readonly walls: Wall[];

  constructor(
    readonly rooms: Room[],
    rules: WallRules,
  ) {
    this.walls = buildWalls(rooms, rules);
  }

  room(name: string): Room {
    const r = this.rooms.find((x) => x.name === name);
    if (!r) throw new Error(`no room ${name}`);
    return r;
  }

  /** Side of a rectangular room as [a, b] in counter-clockwise order (the order an exterior wall runs). */
  edge(name: string, side: Side): [Pt, Pt] {
    const xs = this.room(name).poly.map((p) => p[0]);
    const ys = this.room(name).poly.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (side === "S") return [[x0, y0], [x1, y0]];
    if (side === "E") return [[x1, y0], [x1, y1]];
    if (side === "N") return [[x1, y1], [x0, y1]];
    return [[x0, y1], [x0, y0]];
  }

  /** Point on a side of a rectangular room; t = 0..1 runs west→east on N/S sides and south→north on E/W. */
  side(name: string, side: Side, t: number): Pt {
    const [a, b] = this.edge(name, side);
    const [s, e] = side === "N" || side === "W" ? [b, a] : [a, b];
    return [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t];
  }

  /** Cut an opening centred on point p of whichever wall runs through it. */
  hole(p: Pt, kind: OpeningKind, width: number, sill: number, head: number): this {
    for (const w of this.walls) {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      const u: Pt = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
      const t = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
      const off = Math.abs((p[0] - w.a[0]) * u[1] - (p[1] - w.a[1]) * u[0]);
      if (off < 1e-4 && t > -EPS && t < len + EPS) {
        w.openings.push({ kind, at: Math.round(t * 1000) / 1000, width, sill, head });
        return this;
      }
    }
    throw new Error(`no wall at ${p[0]},${p[1]}`);
  }

  on(name: string, side: Side, t: number, kind: OpeningKind, width: number, sill: number, head: number): this {
    return this.hole(this.side(name, side, t), kind, width, sill, head);
  }

  /** Door in the wall shared by two rooms, at fraction t along the shared stretch. */
  door(a: string, b: string, t = 0.5, width = 0.9, head = 2.1): this {
    const ia = this.rooms.indexOf(this.room(a));
    const ib = this.rooms.indexOf(this.room(b));
    const poly = this.rooms[ia].poly;
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k];
      const q = poly[(k + 1) % poly.length];
      const span = edgeSpans(this.rooms, ia, p, q).find((s) => s.j === ib);
      if (!span) continue;
      if (span.t1 - span.t0 < width + 0.1) throw new Error(`door ${a}-${b} does not fit`);
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const d = span.t0 + (span.t1 - span.t0) * t;
      return this.hole([p[0] + ((q[0] - p[0]) * d) / len, p[1] + ((q[1] - p[1]) * d) / len], "door", width, 0, head);
    }
    throw new Error(`rooms ${a} and ${b} share no wall`);
  }
}

export function shade(kind: Shade["kind"], [a, b]: [Pt, Pt], height: number, depth: number, extend = 0): Shade {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return {
    kind,
    a: [a[0] - u[0] * extend, a[1] - u[1] * extend],
    b: [b[0] + u[0] * extend, b[1] + u[1] * extend],
    height,
    depth,
  };
}

/** Segment of length `width` centred on point c, running in the direction of edge [a, b]. */
export function around([a, b]: [Pt, Pt], c: Pt, width: number): [Pt, Pt] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return [
    [c[0] - (u[0] * width) / 2, c[1] - (u[1] * width) / 2],
    [c[0] + (u[0] * width) / 2, c[1] + (u[1] * width) / 2],
  ];
}

/** Glass (window + clerestory) area per outward compass direction, m². */
export function glassBy(walls: Wall[]): Record<"N" | "E" | "S" | "W", number> {
  const out = { N: 0, E: 0, S: 0, W: 0 };
  for (const w of walls) {
    if (!w.exterior) continue;
    const bearing = (Math.atan2(w.b[1] - w.a[1], -(w.b[0] - w.a[0])) / DEG + 360) % 360;
    const dir = (["N", "E", "S", "W"] as const)[Math.round(bearing / 90) % 4];
    for (const o of w.openings) {
      if (o.kind === "window" || o.kind === "clerestory") out[dir] += o.width * (o.head - o.sill);
    }
  }
  return out;
}

export const coveredArea = (rooms: Room[]) =>
  Math.round(rooms.filter((r) => r.kind !== "courtyard").reduce((s, r) => s + polyArea(r.poly), 0));

/** Rotate a design laid out in a local frame by `deg` (counter-clockwise) about the origin. */
export function rotate(d: PassiveDesign, deg: number): PassiveDesign {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const R = ([x, y]: Pt): Pt => [r3(c * x - s * y), r3(s * x + c * y)];
  return {
    ...d,
    walls: d.walls.map((w) => ({ ...w, a: R(w.a), b: R(w.b) })),
    rooms: d.rooms.map((r) => ({ ...r, poly: r.poly.map(R) })),
    shades: d.shades.map((sh) => ({ ...sh, a: R(sh.a), b: R(sh.b) })),
    roofs: d.roofs.map((rf) => ({ ...rf, poly: rf.poly.map(R) })),
    features: d.features.map((ft) => ({ ...ft, at: R(ft.at) })),
    airflow: d.airflow.map((af) => ({ ...af, path: af.path.map(([x, y, z]) => [...R([x, y]), z] as [number, number, number]) })),
  };
}

