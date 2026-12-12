// Random, rule-checked furniture for the walk-through: Pakistani-home pieces per room kind, laid out along
// the room's own wall directions (designs can be rotated), built only from boxes, cylinders and spheres.
// Pure layout: no three.js here; Furniture.tsx turns the parts into merged meshes.
// Plan coordinates as in passive/types.ts: metres, x = east, y = north; heights are metres above the floor.
import { centroid, facingFrame, pointInPolygon, polygonArea, seeded } from "../passive/build";
import type { OpeningKind, PassiveDesign, Pt, Room, RoomKind } from "../passive/types";
import type { Clearance } from "./nav";

// ---------------------------------------------------------------- materials

export interface MatSpec {
  color: string;
  roughness: number;
  metalness?: number;
  /** Glows warm when the lights are on (tubes, lamp shades). */
  glow?: boolean;
}

export const MATS = {
  woodDark: { color: "#4f3221", roughness: 0.7 },
  woodMid: { color: "#7a5132", roughness: 0.72 },
  woodRed: { color: "#6e3523", roughness: 0.68 },
  woodLight: { color: "#a57a4d", roughness: 0.75 },
  lacquerRed: { color: "#9a2f22", roughness: 0.45 },
  lacquerGreen: { color: "#2f6a4a", roughness: 0.45 },
  lacquerYellow: { color: "#c8952c", roughness: 0.45 },
  fabricRed: { color: "#8e2f2a", roughness: 0.92 },
  fabricMaroon: { color: "#64202e", roughness: 0.92 },
  fabricTeal: { color: "#2d6a67", roughness: 0.92 },
  fabricMustard: { color: "#b6862c", roughness: 0.92 },
  fabricOlive: { color: "#57663a", roughness: 0.92 },
  fabricNavy: { color: "#2c3c60", roughness: 0.92 },
  fabricCream: { color: "#e8dcc0", roughness: 0.92 },
  fabricRose: { color: "#b35f68", roughness: 0.92 },
  cushionGold: { color: "#d0a446", roughness: 0.85 },
  rugRed: { color: "#7c2620", roughness: 0.98 },
  rugNavy: { color: "#253150", roughness: 0.98 },
  rugIvory: { color: "#dccaa2", roughness: 0.98 },
  rugGreen: { color: "#2e5a47", roughness: 0.98 },
  rugGold: { color: "#b5852f", roughness: 0.98 },
  sheetWhite: { color: "#f2efe7", roughness: 0.9 },
  sheetBlue: { color: "#6d8eb6", roughness: 0.9 },
  sheetPink: { color: "#c9868c", roughness: 0.9 },
  sheetGreen: { color: "#86a982", roughness: 0.9 },
  sheetMustard: { color: "#c39a55", roughness: 0.9 },
  blanketRed: { color: "#a33b2c", roughness: 0.95 },
  blanketGrey: { color: "#6f7377", roughness: 0.95 },
  blanketMustard: { color: "#b98a2c", roughness: 0.95 },
  steel: { color: "#a6acb0", roughness: 0.45, metalness: 0.4 },
  steelDark: { color: "#4c5257", roughness: 0.5, metalness: 0.3 },
  chrome: { color: "#d0d4d7", roughness: 0.25, metalness: 0.7 },
  almirahGrey: { color: "#868e93", roughness: 0.5, metalness: 0.25 },
  almirahGreen: { color: "#58725f", roughness: 0.5, metalness: 0.25 },
  almirahMaroon: { color: "#6a3131", roughness: 0.5, metalness: 0.25 },
  almirahBlue: { color: "#486385", roughness: 0.5, metalness: 0.25 },
  white: { color: "#eeede8", roughness: 0.5 },
  ceramic: { color: "#f5f4f0", roughness: 0.25 },
  basinGrey: { color: "#c9ced0", roughness: 0.3 },
  black: { color: "#1d1d1f", roughness: 0.45 },
  screen: { color: "#0b0e13", roughness: 0.2 },
  laminate: { color: "#5d7276", roughness: 0.6 },
  plasticWhite: { color: "#ebeae3", roughness: 0.6 },
  plasticGreen: { color: "#3b774a", roughness: 0.6 },
  plasticMaroon: { color: "#7a2b2b", roughness: 0.6 },
  plasticBlue: { color: "#2c5c96", roughness: 0.6 },
  plasticRed: { color: "#b8322a", roughness: 0.6 },
  water: { color: "#5f8191", roughness: 0.15 },
  terracotta: { color: "#a9573a", roughness: 0.9 },
  potCream: { color: "#d6ccb8", roughness: 0.8 },
  potGreen: { color: "#3f6b59", roughness: 0.6 },
  soil: { color: "#3e2f22", roughness: 1 },
  leaf: { color: "#4a7a3e", roughness: 0.85 },
  leafDark: { color: "#33602f", roughness: 0.85 },
  leafLight: { color: "#6f9c4b", roughness: 0.85 },
  jute: { color: "#c9a66c", roughness: 0.95 },
  juteDark: { color: "#a17f4a", roughness: 0.95 },
  cane: { color: "#b88c52", roughness: 0.8 },
  brass: { color: "#b78d3c", roughness: 0.35, metalness: 0.6 },
  counterBlack: { color: "#33302d", roughness: 0.3 },
  counterMarble: { color: "#dedad1", roughness: 0.3 },
  cardboard: { color: "#b08657", roughness: 0.95 },
  trunkBlue: { color: "#2f5c8a", roughness: 0.45, metalness: 0.3 },
  trunkGreen: { color: "#3d6a49", roughness: 0.45, metalness: 0.3 },
  trunkMaroon: { color: "#7b2c2c", roughness: 0.45, metalness: 0.3 },
  gasGreen: { color: "#4a6b3e", roughness: 0.5, metalness: 0.2 },
  gasRed: { color: "#a3362c", roughness: 0.5, metalness: 0.2 },
  fridgeMaroon: { color: "#7d2630", roughness: 0.35, metalness: 0.2 },
  mirror: { color: "#b8c6cc", roughness: 0.08, metalness: 0.8 },
  glassTop: { color: "#6b8789", roughness: 0.1, metalness: 0.2 },
  stairBody: { color: "#c4bcac", roughness: 0.9 },
  stairTread: { color: "#e3ddd0", roughness: 0.4 },
  glow: { color: "#f6f0e0", roughness: 0.6, glow: true },
  fanWhite: { color: "#ecebe6", roughness: 0.5 },
  fanBrown: { color: "#5f3f2a", roughness: 0.45, metalness: 0.2 },
  fanSteel: { color: "#9ea4a8", roughness: 0.35, metalness: 0.5 },
} as const satisfies Record<string, MatSpec>;

export type Mat = keyof typeof MATS;

// ---------------------------------------------------------------- output

/**
 * One primitive in plan coordinates. Sizes are along the piece's own axes: w along it, h up, d across.
 * Cylinders and spheres fill that box; a cylinder's axis is up unless `axis` lays it along w ("x") or d ("z").
 */
export interface Part {
  shape: "box" | "cyl" | "sphere";
  mat: Mat;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Turn about the vertical, radians, counter-clockwise on the plan from east (three.js rotateY). */
  yaw: number;
  axis?: "x" | "z";
  /** Cylinder top radius / bottom radius. */
  taper?: number;
  /** Lean about the piece's own w axis (top towards its back), radians. */
  tilt?: number;
  /** Lean about the piece's own d axis (+w end up), radians. */
  pitch?: number;
  seg?: number;
}

/** A footprint on the floor: plan polygon (counter-clockwise) and the height band it fills. */
export interface Placed {
  poly: Pt[];
  z0: number;
  z1: number;
  /** Rugs and the like: walked on, so they may lie under other pieces and across walking strips. */
  flat: boolean;
}

/** A stretch of a room side taken by something against or on the wall. */
export interface WallUse {
  side: number;
  t0: number;
  t1: number;
  z0: number;
  z1: number;
  /** Hung on the wall (must not cover an opening) rather than standing against it. */
  mount: boolean;
}

export interface FurnitureItem {
  room: number;
  name: string;
  feet: Placed[];
  uses: WallUse[];
}

export interface FanSpot {
  at: Pt;
  /** Height of the blades. */
  z: number;
  /** Ceiling height above it, where the downrod starts. */
  ceiling: number;
  mat: Mat;
  /** Resting angle of the blades, radians. */
  phase: number;
}

export interface LampSpot {
  /** Plan x, y and height. */
  at: [number, number, number];
  intensity: number;
}

export interface FurnitureLayout {
  parts: Part[];
  fans: FanSpot[];
  lights: LampSpot[];
  items: FurnitureItem[];
}

/** At most this many real point lights for the whole house. */
export const MAX_LIGHTS = 4;
export const FAN_DROP = 0.45;
export const FAN_RADIUS = 0.68;
/** Walking-strip check applies to anything whose underside is below this. */
const HEADROOM = 2.1;
const GAP = 0.03;
const WALL_MARGIN = 0.05;

// ---------------------------------------------------------------- plan maths

type R = () => number;
const add = (p: Pt, v: Pt, k = 1): Pt => [p[0] + v[0] * k, p[1] + v[1] * k];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const left = (v: Pt): Pt => [-v[1], v[0]];
const turn = (u: Pt, a: number): Pt => [u[0] * Math.cos(a) - u[1] * Math.sin(a), u[0] * Math.sin(a) + u[1] * Math.cos(a)];
const HALF_PI = Math.PI / 2;

const pick = <T>(r: R, a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
const between = (r: R, a: number, b: number) => a + (b - a) * r();

/** Rectangle x0..x1 along u, y0..y1 along left(u), from o; counter-clockwise. */
function rectPoly(o: Pt, u: Pt, x0: number, x1: number, y0: number, y1: number): Pt[] {
  const n = left(u);
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => [o[0] + u[0] * x + n[0] * y, o[1] + u[1] * x + n[1] * y] as Pt);
}

function pointSegDist(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t);
}

function segsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0);
}

function segSegDist(a: Pt, b: Pt, c: Pt, d: Pt): number {
  if (segsCross(a, b, c, d)) return 0;
  return Math.min(pointSegDist(a, c, d), pointSegDist(b, c, d), pointSegDist(c, a, b), pointSegDist(d, a, b));
}

/** Distance from a convex polygon to a segment (0 when they touch or overlap). */
function polySegDist(poly: Pt[], a: Pt, b: Pt): number {
  if (pointInPolygon(a, poly)) return 0;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, segSegDist(poly[i], poly[(i + 1) % poly.length], a, b));
  return m;
}

/** Separating-axis test for convex polygons: true when closer than `gap`. */
function overlaps(A: Pt[], B: Pt[], gap: number): boolean {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const e = sub(P[(i + 1) % P.length], P[i]);
      const l = Math.hypot(e[0], e[1]);
      if (l < 1e-9) continue;
      const ax: Pt = [-e[1] / l, e[0] / l];
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const p of A) {
        const s = dot(p, ax);
        a0 = Math.min(a0, s);
        a1 = Math.max(a1, s);
      }
      for (const p of B) {
        const s = dot(p, ax);
        b0 = Math.min(b0, s);
        b1 = Math.max(b1, s);
      }
      if (a1 + gap <= b0 || b1 + gap <= a0) return false;
    }
  }
  return true;
}

/**
 * Every corner inside the outline and no outline edge cutting in (concave rooms). The polygon is pulled in
 * by 0.1 mm first, so a piece standing exactly on the inset line counts as inside.
 */
function insidePoly(poly: Pt[], outline: Pt[]): boolean {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const pts = poly.map(([x, y]): Pt => {
    const l = Math.hypot(cx - x, cy - y) || 1;
    return [x + ((cx - x) * 1e-4) / l, y + ((cy - y) * 1e-4) / l];
  });
  if (!pts.every((p) => pointInPolygon(p, outline))) return false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    for (let j = 0; j < outline.length; j++) {
      if (segsCross(a, b, outline[j], outline[(j + 1) % outline.length])) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- rooms

interface Hole {
  t0: number;
  t1: number;
  kind: OpeningKind;
  sill: number;
  head: number;
  face: number;
}

interface Cover {
  t0: number;
  t1: number;
  /** Wall half-thickness: where its inner face is. */
  face: number;
  height: number;
  exterior: boolean;
}

/** One edge of a room outline, seen from inside: t runs along u from p, n points into the room. */
interface Side {
  p: Pt;
  u: Pt;
  n: Pt;
  len: number;
  /** Distance from the edge line to the line furniture may touch. */
  d: number;
  /** Extent of the inset outline along this side. */
  a: number;
  b: number;
  cover: Cover[];
  holes: Hole[];
}

interface Zone {
  poly: Pt[];
  door: boolean;
  sill: number;
  head: number;
}

interface Ctx {
  design: PassiveDesign;
  room: Room;
  index: number;
  r: R;
  sides: Side[];
  inset: Pt[];
  area: number;
  /** Height of the ceiling over the room middle; null when open to the sky. */
  ceiling: number | null;
  /** Lowest wall top round the room, for things hung on walls. */
  wallTop: number;
  clear: Clearance[];
  zones: Zone[];
  feet: Placed[];
  uses: WallUse[];
  parts: Part[];
  items: FurnitureItem[];
  lights: (LampSpot & { rank: number })[];
}

const SLAB: Record<string, number> = { "flat-insulated": 0.3, "cool-white": 0.25, green: 0.35 };

function sidesOf(design: PassiveDesign, room: Room): Side[] {
  const poly = room.poly;
  const sides: Side[] = poly.map((p, k) => {
    const q = poly[(k + 1) % poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const u: Pt = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const n = left(u);
    const raw: Cover[] = [];
    const holes: Hole[] = [];
    for (const w of design.walls) {
      const wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      if (wl < 1e-6) continue;
      const wu: Pt = [(w.b[0] - w.a[0]) / wl, (w.b[1] - w.a[1]) / wl];
      // Rotated designs carry millimetre rounding: accept walls a little off the edge line, and push the
      // inset in by however far the wall leans into the room.
      const offA = cross(u, sub(w.a, p));
      const offB = cross(u, sub(w.b, p));
      if (Math.abs(cross(u, wu)) > 2e-3 || Math.abs(offA) > 0.02 || Math.abs(offB) > 0.02) continue;
      const ta = dot(sub(w.a, p), u);
      const tb = dot(sub(w.b, p), u);
      const lo = Math.max(0, Math.min(ta, tb));
      const hi = Math.min(len, Math.max(ta, tb));
      if (hi - lo < 0.05) continue;
      const offAt = (t: number) => offA + ((offB - offA) * (t - ta)) / (tb - ta || 1);
      const face = w.thickness / 2 + Math.max(0, offAt(lo), offAt(hi));
      raw.push({ t0: lo, t1: hi, face, height: w.height, exterior: w.exterior });
      for (const o of w.openings) {
        const t = dot(sub(add(w.a, wu, o.at), p), u);
        if (t < lo - 0.01 || t > hi + 0.01) continue;
        holes.push({ t0: t - o.width / 2, t1: t + o.width / 2, kind: o.kind, sill: o.sill, head: o.head, face });
      }
    }
    raw.sort((x, y) => x.t0 - y.t0);
    const cover: Cover[] = [];
    for (const c of raw) {
      const last = cover[cover.length - 1];
      if (last && c.t0 <= last.t1 + 0.01) {
        last.t1 = Math.max(last.t1, c.t1);
        last.face = Math.max(last.face, c.face);
        last.height = Math.min(last.height, c.height);
        last.exterior ||= c.exterior;
      } else cover.push({ ...c });
    }
    const d = (cover.length ? Math.max(...cover.map((c) => c.face)) : 0) + WALL_MARGIN;
    return { p, u, n, len, d, a: 0, b: len, cover, holes };
  });
  // Inset outline: each side moved in by its own distance, corners where neighbours meet.
  const m = sides.length;
  const corner = (k: number): Pt => {
    const s1 = sides[(k - 1 + m) % m];
    const s2 = sides[k];
    const P1 = add(s1.p, s1.n, s1.d);
    const P2 = add(s2.p, s2.n, s2.d);
    const den = cross(s1.u, s2.u);
    if (Math.abs(den) < 1e-6) return P2;
    return add(P1, s1.u, cross(sub(P2, P1), s2.u) / den);
  };
  const verts = sides.map((_, k) => corner(k));
  sides.forEach((s, k) => {
    s.a = dot(sub(verts[k], s.p), s.u);
    s.b = dot(sub(verts[(k + 1) % m], s.p), s.u);
  });
  return sides;
}

/** Ceiling height at a plan point inside a room, or null when no roof covers it. */
function ceilingAt(design: PassiveDesign, wallTop: number, p: Pt): number | null {
  let covered = false;
  let h = wallTop;
  for (const roof of design.roofs) {
    if (!pointInPolygon(p, roof.poly)) continue;
    covered = true;
    // A vault springs from the wall tops; flat slabs hang their thickness below the roof top.
    if (roof.kind !== "vault") h = Math.min(h, roof.height - (SLAB[roof.kind] ?? 0.25));
  }
  return covered && Number.isFinite(h) ? h : null;
}

/** Wind catcher and solar chimney shafts stand on the floor. */
function towerFeet(design: PassiveDesign): Placed[] {
  const out: Placed[] = [];
  for (const ft of design.features) {
    if (ft.kind !== "windcatcher" && ft.kind !== "solar-chimney") continue;
    const [w, d] = ft.size ?? [1.4, 1.4];
    const f = facingFrame(ft.at, ft.facing ?? 0);
    // Symmetric about the feature's centre, so the frame's handedness does not matter.
    out.push({ poly: rectPoly(f.p, f.u, -w / 2 - 0.05, w / 2 + 0.05, -d / 2 - 0.05, d / 2 + 0.05), z0: 0, z1: 99, flat: false });
  }
  return out;
}

// ---------------------------------------------------------------- drawing kit

interface PartOpt {
  spin?: number;
  tilt?: number;
  pitch?: number;
  taper?: number;
  seg?: number;
  /** Cylinder radius across (d), when it differs from the radius along (w). */
  ry?: number;
}

/** Draws in a piece's own frame: x along u, y into the room (left of u), z up. */
class Kit {
  private readonly n: Pt;
  private readonly yaw: number;

  constructor(
    private readonly out: Part[],
    private readonly o: Pt,
    private readonly u: Pt,
    /** Where the wall face is (y, usually just behind 0) for things hung on the wall. */
    readonly wy: number,
  ) {
    this.n = left(u);
    this.yaw = Math.atan2(u[1], u[0]);
  }

  private put(shape: Part["shape"], mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, opt?: PartOpt, axis?: Part["axis"]) {
    if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
    const p = add(add(this.o, this.u, x), this.n, y);
    const part: Part = { shape, mat, x: p[0], y: p[1], z, w, h, d, yaw: this.yaw + (opt?.spin ?? 0) };
    if (axis) part.axis = axis;
    if (opt?.taper !== undefined) part.taper = opt.taper;
    if (opt?.tilt) part.tilt = opt.tilt;
    if (opt?.pitch) part.pitch = opt.pitch;
    if (opt?.seg) part.seg = opt.seg;
    this.out.push(part);
  }

  box(mat: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, opt?: PartOpt) {
    this.put("box", mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y1 - y0, opt);
  }

  cyl(mat: Mat, x: number, y: number, r: number, z0: number, z1: number, opt?: PartOpt) {
    this.put("cyl", mat, x, y, (z0 + z1) / 2, 2 * r, z1 - z0, 2 * (opt?.ry ?? r), opt);
  }

  /** Horizontal cylinder along x. */
  rodX(mat: Mat, x0: number, x1: number, y: number, z: number, r: number, opt?: PartOpt) {
    this.put("cyl", mat, (x0 + x1) / 2, y, z, x1 - x0, 2 * r, 2 * (opt?.ry ?? r), opt, "x");
  }

  /** Horizontal cylinder along y. */
  rodY(mat: Mat, x: number, y0: number, y1: number, z: number, r: number, opt?: PartOpt) {
    this.put("cyl", mat, x, (y0 + y1) / 2, z, 2 * r, 2 * r, y1 - y0, opt, "z");
  }

  ball(mat: Mat, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, opt?: PartOpt) {
    this.put("sphere", mat, x, y, z, 2 * rx, 2 * rz, 2 * ry, opt);
  }
}

// ---------------------------------------------------------------- pieces

interface Foot {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z1: number;
  z0?: number;
  flat?: boolean;
}

/** Hung on the wall the piece backs onto: x along the wall, z height. */
interface Mount {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

interface Model {
  name: string;
  foot: Foot[];
  mount?: Mount[];
  draw: (k: Kit) => void;
  /** Lamp position in the piece's frame, for a real light. */
  glow?: [number, number, number];
}

const WOODS: Mat[] = ["woodDark", "woodMid", "woodRed", "woodLight"];
const SOFA_FABRICS: Mat[] = ["fabricRed", "fabricMaroon", "fabricTeal", "fabricMustard", "fabricOlive", "fabricNavy"];
const ACCENTS: Mat[] = ["fabricCream", "cushionGold", "fabricRose", "fabricTeal", "fabricMustard"];
const SHEETS: Mat[] = ["sheetWhite", "sheetBlue", "sheetPink", "sheetGreen", "sheetMustard"];
const BLANKETS: Mat[] = ["blanketRed", "blanketGrey", "blanketMustard", "fabricNavy"];
const RUGS: [Mat, Mat, Mat][] = [
  ["rugRed", "rugIvory", "rugNavy"],
  ["rugNavy", "rugRed", "rugGold"],
  ["rugGreen", "rugIvory", "rugRed"],
  ["rugRed", "rugNavy", "rugIvory"],
];
const PLASTICS: Mat[] = ["plasticWhite", "plasticGreen", "plasticMaroon", "plasticBlue"];

function sofa(r: R, seats: number, fab: Mat, wood: Mat, accent: Mat, woodArms: boolean): Model {
  const seatW = seats === 1 ? 0.62 : between(r, 0.6, 0.68);
  const arm = woodArms ? 0.12 : 0.17;
  const W = seats * seatW + 2 * arm;
  const D = 0.85;
  return {
    name: seats === 1 ? "armchair" : `${seats}-seater sofa`,
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: 0.86 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.07, D - 0.07]) k.cyl(wood, sx * (W / 2 - 0.07), y, 0.03, 0, 0.1, { seg: 8 });
      k.box(fab, -W / 2 + arm, W / 2 - arm, 0.02, D - 0.02, 0.1, 0.32);
      k.box(fab, -W / 2, W / 2, 0, 0.2, 0.1, 0.84);
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -W / 2 : W / 2 - arm;
        k.box(woodArms ? wood : fab, x0, x0 + arm, 0, D, 0.1, woodArms ? 0.6 : 0.62);
        if (woodArms) k.box(fab, x0 + 0.02, x0 + arm - 0.02, 0.2, D - 0.05, 0.6, 0.63);
      }
      for (let i = 0; i < seats; i++) {
        const x0 = -W / 2 + arm + i * seatW;
        k.box(fab, x0 + 0.01, x0 + seatW - 0.01, 0.2, D - 0.01, 0.32, 0.45);
        k.box(fab, x0 + 0.02, x0 + seatW - 0.02, 0.2, 0.36, 0.45, 0.82, { tilt: 0.12 });
      }
      if (seats > 1) {
        for (const sx of [-1, 1]) {
          const x = sx * (W / 2 - arm - 0.24);
          k.box(accent, x - 0.19, x + 0.19, 0.36, 0.47, 0.45, 0.8, { tilt: 0.3, spin: sx * 0.15 });
        }
      } else {
        k.box(accent, -0.18, 0.18, 0.36, 0.47, 0.45, 0.75, { tilt: 0.3 });
      }
    },
  };
}

/** Centred on its origin. */
function centreTable(r: R, wood: Mat): Model {
  const W = between(r, 0.95, 1.2);
  const D = between(r, 0.5, 0.6);
  const glass = r() < 0.4;
  return {
    name: "centre table",
    foot: [{ x0: -W / 2, x1: W / 2, y0: -D / 2, y1: D / 2, z1: 0.45 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.box(wood, sx * (W / 2 - 0.06) - 0.025, sx * (W / 2 - 0.06) + 0.025, sy * (D / 2 - 0.06) - 0.025, sy * (D / 2 - 0.06) + 0.025, 0, 0.41);
      k.box(wood, -W / 2 + 0.04, W / 2 - 0.04, -D / 2 + 0.04, D / 2 - 0.04, 0.1, 0.12);
      if (glass) {
        k.box(wood, -W / 2, W / 2, -D / 2, D / 2, 0.38, 0.41);
        k.box("glassTop", -W / 2 + 0.05, W / 2 - 0.05, -D / 2 + 0.05, D / 2 - 0.05, 0.41, 0.425);
      } else k.box(wood, -W / 2, W / 2, -D / 2, D / 2, 0.39, 0.43);
      // A bowl of fruit or a tissue box: something on it.
      if (r() < 0.5) k.cyl("brass", 0, 0, 0.11, 0.425, 0.48, { taper: 1.4, seg: 10 });
      else k.box("fabricCream", -0.12, 0.12, -0.06, 0.06, 0.425, 0.5);
    },
  };
}

/** Centred flat rug with a border and a centre medallion. */
function rug(r: R, W: number, D: number): Model {
  const [border, field, medal] = pick(r, RUGS);
  return {
    name: "rug",
    foot: [{ x0: -W / 2, x1: W / 2, y0: -D / 2, y1: D / 2, z1: 0.02, flat: true }],
    draw(k) {
      k.box(border, -W / 2, W / 2, -D / 2, D / 2, 0, 0.01);
      k.box(field, -W / 2 + 0.12, W / 2 - 0.12, -D / 2 + 0.12, D / 2 - 0.12, 0.01, 0.014);
      const m = Math.min(W, D) * 0.28;
      k.box(medal, -m / 2, m / 2, -m / 2, m / 2, 0.014, 0.017, { spin: Math.PI / 4 });
    },
  };
}

function tableLamp(k: Kit, x: number, y: number, z: number, shade: Mat) {
  k.cyl(shade === "glow" ? "brass" : "woodDark", x, y, 0.07, z, z + 0.04, { seg: 10 });
  k.cyl("brass", x, y, 0.014, z + 0.04, z + 0.32, { seg: 6 });
  k.cyl("glow", x, y, 0.17, z + 0.26, z + 0.5, { taper: 0.62, seg: 12 });
}

function sideTable(r: R, wood: Mat, lamp: boolean): Model {
  const W = between(r, 0.4, 0.48);
  const D = 0.4;
  const H = between(r, 0.5, 0.58);
  return {
    name: lamp ? "side table with lamp" : "side table",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: lamp ? H + 0.5 : H + 0.05 }],
    glow: lamp ? [0, D / 2, H + 0.4] : undefined,
    draw(k) {
      k.box(wood, -W / 2, W / 2, 0, D, 0.08, H);
      k.box("woodDark", -W / 2 + 0.03, W / 2 - 0.03, D, D + 0.004, H - 0.16, H - 0.04);
      k.cyl("brass", 0, D + 0.01, 0.012, H - 0.11, H - 0.09, { seg: 6 });
      for (const sx of [-1, 1]) for (const y of [0.04, D - 0.04]) k.box(wood, sx * (W / 2 - 0.04) - 0.02, sx * (W / 2 - 0.04) + 0.02, y - 0.02, y + 0.02, 0, 0.08);
      if (lamp) tableLamp(k, 0, D / 2, H, "glow");
      else k.cyl("steelDark", 0.05, D / 2, 0.04, H, H + 0.04, { seg: 8 });
    },
  };
}

function plant(r: R, big = false): Model {
  const pr = big ? between(r, 0.2, 0.27) : between(r, 0.13, 0.19);
  const ph = pr * between(r, 1.5, 2.0);
  const pot = pick(r, ["terracotta", "terracotta", "potCream", "potGreen"] as Mat[]);
  const kind = Math.floor(r() * 3);
  const leafA = pick(r, ["leaf", "leafDark", "leafLight"] as Mat[]);
  const leafB: Mat = leafA === "leafDark" ? "leaf" : "leafDark";
  const spread = kind === 0 ? pr * 1.45 : kind === 1 ? pr * 1.05 : pr * 1.3;
  const fr = Math.max(pr * 1.06, spread);
  const top = kind === 0 ? ph + pr * 2.6 : kind === 1 ? ph + between(r, 0.55, 0.85) * (big ? 1.3 : 1) : ph + pr * 4.5;
  const seeds = Array.from({ length: 7 }, () => r());
  return {
    name: big ? "big potted plant" : "potted plant",
    foot: [{ x0: -fr, x1: fr, y0: 0, y1: 2 * fr, z1: top }],
    draw(k) {
      const y = fr;
      k.cyl(pot, 0, y, pr / 1.25, 0, ph - 0.05, { taper: 1.25, seg: 12 });
      k.cyl(pot, 0, y, pr * 1.04, ph - 0.05, ph, { seg: 12 });
      k.cyl("soil", 0, y, pr * 0.95, ph - 0.04, ph - 0.01, { seg: 10 });
      if (kind === 0) {
        k.ball(leafA, 0, y, ph + pr * 1.3, pr * 1.35, pr * 1.35, pr * 1.25);
        k.ball(leafB, pr * 0.5, y + pr * 0.3, ph + pr * 1.9, pr * 0.9);
        k.ball(leafB, -pr * 0.55, y - pr * 0.25, ph + pr * 1.75, pr * 0.85);
      } else if (kind === 1) {
        const h = top - ph;
        for (let i = 0; i < 7; i++) {
          const a = seeds[i] * Math.PI * 2;
          const off = pr * 0.45;
          const hh = h * (0.55 + 0.45 * ((i * 0.37 + seeds[i]) % 1));
          k.box(i % 2 ? leafA : leafB, Math.cos(a) * off - 0.035, Math.cos(a) * off + 0.035, y + Math.sin(a) * off - 0.01, y + Math.sin(a) * off + 0.01, ph - 0.02, ph + hh, {
            spin: a,
            tilt: (seeds[i] - 0.5) * 0.3,
          });
        }
      } else {
        k.cyl("woodMid", 0, y, 0.015, ph, top - pr, { seg: 6 });
        for (let i = 0; i < 4; i++) {
          const a = seeds[i] * Math.PI * 2;
          const z = ph + pr * (1.1 + i * 0.85);
          k.ball(i % 2 ? leafA : leafB, Math.cos(a) * pr * 0.35, y + Math.sin(a) * pr * 0.35, z, pr * 0.95, pr * 0.95, pr * 0.7);
        }
      }
    },
  };
}

function tvConsole(r: R, wood: Mat, tvZ: number): Model {
  const W = between(r, 1.3, 1.75);
  const D = 0.4;
  const H = between(r, 0.45, 0.55);
  const tvW = between(r, 0.98, 1.25);
  const tvH = tvW * 0.58;
  return {
    name: "TV console + TV",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H + 0.12 }],
    mount: [{ x0: -tvW / 2, x1: tvW / 2, z0: tvZ, z1: tvZ + tvH }],
    draw(k) {
      k.box(wood, -W / 2, W / 2, 0, D, 0.06, H);
      k.box("black", -W / 2 + 0.03, W / 2 - 0.03, 0.02, D - 0.03, 0, 0.06);
      const doors = W > 1.5 ? 3 : 2;
      for (let i = 1; i < doors; i++) k.box("woodDark", -W / 2 + (W * i) / doors - 0.006, -W / 2 + (W * i) / doors + 0.006, D, D + 0.005, 0.1, H - 0.04);
      for (let i = 0; i < doors; i++) k.box("brass", -W / 2 + (W * (i + 0.5)) / doors - 0.05, -W / 2 + (W * (i + 0.5)) / doors + 0.05, D, D + 0.012, H - 0.09, H - 0.07);
      k.box("black", -0.17, 0.17, 0.1, 0.3, H, H + 0.05);
      k.cyl("brass", W / 2 - 0.16, D / 2, 0.06, H, H + 0.12, { taper: 0.6, seg: 10 });
      k.box("black", -tvW / 2, tvW / 2, k.wy, k.wy + 0.05, tvZ, tvZ + tvH);
      k.box("screen", -tvW / 2 + 0.015, tvW / 2 - 0.015, k.wy + 0.05, k.wy + 0.056, tvZ + 0.015, tvZ + tvH - 0.015);
    },
  };
}

function showcase(r: R, wood: Mat): Model {
  const W = between(r, 0.95, 1.25);
  const D = 0.42;
  const H = between(r, 1.75, 1.95);
  return {
    name: "crockery showcase",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H }],
    draw(k) {
      k.box(wood, -W / 2, W / 2, 0, D, 0, 0.75);
      k.box(wood, -W / 2, -W / 2 + 0.05, 0, D, 0.75, H);
      k.box(wood, W / 2 - 0.05, W / 2, 0, D, 0.75, H);
      k.box(wood, -W / 2, W / 2, 0, D, H - 0.06, H);
      k.box(wood, -W / 2 + 0.05, W / 2 - 0.05, 0, 0.02, 0.75, H - 0.06);
      k.box("woodDark", -0.006, 0.006, D, D + 0.005, 0.08, 0.7);
      for (const z of [1.1, 1.45]) k.box("glassTop", -W / 2 + 0.05, W / 2 - 0.05, 0.02, D - 0.03, z, z + 0.012);
      // Plates stood up on each shelf, then the glass doors.
      for (const z of [0.75, 1.112, 1.462]) {
        for (let x = -W / 2 + 0.16; x < W / 2 - 0.12; x += 0.2) k.cyl(r() < 0.5 ? "ceramic" : "basinGrey", x, 0.1, 0.09, z + 0.09, z + 0.1, { seg: 12 });
        k.cyl("ceramic", W / 2 - 0.18, D / 2, 0.04, z, z + 0.11, { seg: 8 });
      }
      k.box("glassTop", -W / 2 + 0.05, W / 2 - 0.05, D - 0.02, D - 0.01, 0.75, H - 0.06);
      k.box(wood, -0.01, 0.01, D - 0.025, D, 0.75, H - 0.06);
    },
  };
}

function ac(z0: number): Model {
  const W = 0.95;
  return {
    name: "split AC",
    foot: [],
    mount: [{ x0: -W / 2, x1: W / 2, z0, z1: z0 + 0.3 }],
    draw(k) {
      const y = k.wy;
      k.box("white", -W / 2, W / 2, y, y + 0.2, z0 + 0.04, z0 + 0.3);
      k.rodX("white", -W / 2, W / 2, y + 0.12, z0 + 0.06, 0.06, { seg: 10 });
      k.box("steelDark", -W / 2 + 0.06, W / 2 - 0.06, y + 0.17, y + 0.185, z0 + 0.02, z0 + 0.05);
      k.box("screen", W / 2 - 0.14, W / 2 - 0.08, y + 0.2, y + 0.204, z0 + 0.18, z0 + 0.21);
    },
  };
}

function tube(len: number, z: number): Model {
  return {
    name: "tube light",
    foot: [],
    mount: [{ x0: -len / 2 - 0.03, x1: len / 2 + 0.03, z0: z - 0.05, z1: z + 0.05 }],
    draw(k) {
      const y = k.wy;
      k.box("white", -len / 2 - 0.03, len / 2 + 0.03, y, y + 0.05, z - 0.035, z + 0.035);
      k.rodX("glow", -len / 2, len / 2, y + 0.075, z, 0.016, { seg: 8 });
    },
  };
}

function clock(z: number): Model {
  return {
    name: "wall clock",
    foot: [],
    mount: [{ x0: -0.17, x1: 0.17, z0: z - 0.17, z1: z + 0.17 }],
    draw(k) {
      k.rodY("woodDark", 0, k.wy, k.wy + 0.04, z, 0.17, { seg: 16 });
      k.rodY("white", 0, k.wy + 0.04, k.wy + 0.045, z, 0.145, { seg: 16 });
      k.box("black", -0.004, 0.004, k.wy + 0.045, k.wy + 0.05, z, z + 0.1);
      k.box("black", 0, 0.075, k.wy + 0.045, k.wy + 0.05, z - 0.004, z + 0.004);
    },
  };
}

function bed(r: R, wood: Mat, W: number): Model {
  const L = W < 1.3 ? 1.9 : between(r, 1.95, 2.02);
  const hb = between(r, 0.95, 1.25);
  const padded = r() < 0.5;
  const footboard = r() < 0.5;
  const sheet = pick(r, SHEETS);
  const blanket = pick(r, BLANKETS);
  const pillow: Mat = sheet === "sheetWhite" ? pick(r, ["sheetPink", "sheetBlue"] as Mat[]) : "sheetWhite";
  const pad = pick(r, ["fabricCream", "fabricMaroon", "fabricNavy", "fabricTeal"] as Mat[]);
  const e = W / 2 + 0.06;
  return {
    name: W >= 1.8 ? "king bed" : W >= 1.3 ? "double bed" : "single bed",
    foot: [
      { x0: -e, x1: e, y0: 0, y1: 0.12, z1: hb },
      { x0: -e, x1: e, y0: 0.12, y1: L + 0.12, z1: footboard ? 0.75 : 0.74 },
    ],
    draw(k) {
      k.box(wood, -e, e, 0, 0.08, 0, hb);
      if (padded) k.box(pad, -W / 2 + 0.08, W / 2 - 0.08, 0.08, 0.12, 0.5, hb - 0.1);
      else k.box("woodDark", -W / 2 + 0.1, W / 2 - 0.1, 0.08, 0.1, hb - 0.3, hb - 0.12);
      k.box(wood, -W / 2 - 0.04, W / 2 + 0.04, 0.08, L + 0.08, 0.18, 0.4);
      for (const sx of [-1, 1]) k.box(wood, sx * (W / 2 - 0.01) - 0.05, sx * (W / 2 - 0.01) + 0.05, L - 0.02, L + 0.08, 0, 0.18);
      if (footboard) k.box(wood, -e, e, L + 0.08, L + 0.12, 0, 0.55);
      k.box("sheetWhite", -W / 2, W / 2, 0.1, L, 0.4, 0.6);
      k.box(sheet, -W / 2 - 0.01, W / 2 + 0.01, 0.09, L + 0.01, 0.46, 0.615);
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -W / 2 + 0.07 : 0.04;
        k.box(pillow, x0, x0 + W / 2 - 0.11, 0.15, 0.5, 0.615, 0.74, { tilt: 0.3 });
      }
      k.box(blanket, -W / 2 + 0.03, W / 2 - 0.03, L - 0.55, L - 0.18, 0.615, 0.71);
      k.box(blanket, -W / 2 + 0.03, W / 2 - 0.03, L - 0.55, L - 0.53, 0.6, 0.705);
    },
  };
}

function almirah(r: R): Model {
  const steel = r() < 0.6;
  if (steel) {
    const W = between(r, 0.88, 1.0);
    const D = 0.5;
    const H = between(r, 1.82, 1.95);
    const mat = pick(r, ["almirahGrey", "almirahGreen", "almirahMaroon", "almirahBlue"] as Mat[]);
    return {
      name: "steel almirah",
      foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D + 0.03, z1: H }],
      draw(k) {
        k.box("steelDark", -W / 2 + 0.02, W / 2 - 0.02, 0.02, D - 0.02, 0, 0.08);
        k.box(mat, -W / 2, W / 2, 0, D, 0.08, H);
        k.box("steelDark", -0.004, 0.004, D, D + 0.004, 0.12, H - 0.05);
        for (const sx of [-1, 1]) k.cyl("chrome", sx * 0.05, D + 0.02, 0.012, 0.95, 1.15, { seg: 6 });
        k.box("chrome", 0.09, 0.12, D, D + 0.01, 1.2, 1.24);
        k.box(mat, -W / 2 - 0.01, W / 2 + 0.01, -0.005, D + 0.01, H - 0.03, H);
      },
    };
  }
  const W = between(r, 1.2, 1.5);
  const D = 0.58;
  const H = between(r, 2.0, 2.1);
  const wood = pick(r, WOODS);
  const doors = W > 1.35 ? 3 : 2;
  return {
    name: "wooden wardrobe",
    foot: [{ x0: -W / 2 - 0.02, x1: W / 2 + 0.02, y0: 0, y1: D + 0.03, z1: H }],
    draw(k) {
      k.box("woodDark", -W / 2 + 0.02, W / 2 - 0.02, 0.02, D - 0.02, 0, 0.08);
      k.box(wood, -W / 2, W / 2, 0, D, 0.08, H - 0.06);
      k.box(wood, -W / 2 - 0.02, W / 2 + 0.02, 0, D + 0.02, H - 0.06, H);
      for (let i = 1; i < doors; i++) {
        const x = -W / 2 + (W * i) / doors;
        k.box("woodDark", x - 0.005, x + 0.005, D, D + 0.004, 0.12, H - 0.1);
      }
      for (let i = 0; i < doors; i++) {
        const x = -W / 2 + (W * (i + 0.5)) / doors;
        k.box("woodDark", x - W / doors / 2 + 0.06, x + W / doors / 2 - 0.06, D, D + 0.006, 1.45, H - 0.16);
        k.cyl("brass", x + (i < doors / 2 ? 0.16 : -0.16) * (W / doors / 0.5), D + 0.015, 0.018, 1.0, 1.04, { seg: 8 });
      }
    },
  };
}

function dressingTable(r: R, wood: Mat): Model {
  const W = between(r, 0.9, 1.1);
  const D = 0.42;
  const mw = W * between(r, 0.6, 0.75);
  const mh = between(r, 0.8, 0.95);
  return {
    name: "dressing table + mirror",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: 0.76 + mh }],
    mount: [{ x0: -mw / 2, x1: mw / 2, z0: 0.76, z1: 0.76 + mh }],
    draw(k) {
      k.box(wood, -W / 2, W / 2, 0, D, 0.08, 0.76);
      for (const sx of [-1, 1]) for (const y of [0.04, D - 0.04]) k.box(wood, sx * (W / 2 - 0.04) - 0.02, sx * (W / 2 - 0.04) + 0.02, y - 0.02, y + 0.02, 0, 0.08);
      for (const z of [0.3, 0.55]) k.box("woodDark", -W / 2 + 0.03, W / 2 - 0.03, D, D + 0.004, z - 0.005, z + 0.005);
      for (const z of [0.42, 0.66]) k.box("brass", -0.05, 0.05, D, D + 0.012, z - 0.01, z + 0.01);
      k.box(wood, -mw / 2, mw / 2, 0, 0.05, 0.76, 0.76 + mh);
      k.box("mirror", -mw / 2 + 0.05, mw / 2 - 0.05, 0.05, 0.056, 0.8, 0.76 + mh - 0.05);
      const bottles: Mat[] = ["fabricRose", "glassTop", "brass", "plasticBlue"];
      bottles.forEach((m, i) => k.cyl(m, W / 2 - 0.08 - i * 0.07, 0.18 + (i % 2) * 0.08, 0.025, 0.76, 0.76 + 0.08 + (i % 3) * 0.04, { seg: 8 }));
    },
  };
}

function stool(r: R, wood: Mat): Model {
  const fab = pick(r, ACCENTS);
  return {
    name: "stool",
    foot: [{ x0: -0.19, x1: 0.19, y0: 0, y1: 0.38, z1: 0.47 }],
    draw(k) {
      k.cyl(wood, 0, 0.19, 0.17, 0, 0.38, { taper: 1.05, seg: 12 });
      k.cyl(fab, 0, 0.19, 0.18, 0.38, 0.46, { seg: 12 });
    },
  };
}

interface Spot {
  x0: number;
  x1: number;
  sill: number;
}

function counter(r: R, L: number, holes: Spot[], body: Mat, top: Mat): Model {
  const D = 0.62;
  // Sink under a window when there is one in reach, stove away from it.
  const room = L / 2 - 0.45;
  const win = holes.find((h) => h.sill >= 0.92 && (h.x0 + h.x1) / 2 > -room && (h.x0 + h.x1) / 2 < room);
  const sinkX = win ? Math.max(-room, Math.min(room, (win.x0 + win.x1) / 2)) : (r() < 0.5 ? -1 : 1) * between(r, 0.1, room);
  let stoveX = sinkX > 0 ? -between(r, 0.1, room) : between(r, 0.1, room);
  if (Math.abs(stoveX - sinkX) < 0.9) stoveX = sinkX > 0 ? sinkX - 0.9 : sinkX + 0.9;
  if (Math.abs(stoveX) > L / 2 - 0.38) stoveX = NaN;
  const pot = r() < 0.6;
  const foot: Foot[] = [
    { x0: -L / 2, x1: L / 2, y0: 0, y1: D + 0.02, z1: 0.93 },
    { x0: sinkX - 0.06, x1: sinkX + 0.06, y0: 0, y1: 0.24, z1: 1.17 },
  ];
  if (pot && !Number.isNaN(stoveX)) foot.push({ x0: stoveX - 0.14, x1: stoveX + 0.14, y0: 0.15, y1: 0.45, z1: 1.12 });
  return {
    name: "kitchen counter (stove + sink)",
    foot,
    draw(k) {
      k.box("black", -L / 2, L / 2, 0, D - 0.06, 0, 0.1);
      k.box(body, -L / 2, L / 2, 0, D - 0.02, 0.1, 0.86);
      const n = Math.max(2, Math.round(L / 0.5));
      for (let i = 0; i <= n; i++) {
        const x = -L / 2 + (L * i) / n;
        if (i > 0 && i < n) k.box("black", x - 0.004, x + 0.004, D - 0.02, D - 0.016, 0.14, 0.84);
        if (i < n) k.box("chrome", x + L / n / 2 - 0.06, x + L / n / 2 + 0.06, D - 0.02, D - 0.005, 0.76, 0.78);
      }
      k.box(top, -L / 2, L / 2, k.wy, D + 0.02, 0.86, 0.9);
      k.box("steel", sinkX - 0.4, sinkX + 0.4, 0.08, 0.55, 0.9, 0.912);
      k.box("steelDark", sinkX - 0.33, sinkX + 0.33, 0.13, 0.5, 0.905, 0.915);
      k.cyl("chrome", sinkX, 0.05, 0.016, 0.9, 1.16, { seg: 8 });
      k.rodY("chrome", sinkX, 0.05, 0.24, 1.15, 0.012, { seg: 6 });
      if (!Number.isNaN(stoveX)) {
        k.box("steel", stoveX - 0.36, stoveX + 0.36, 0.12, 0.5, 0.9, 0.97);
        for (const dx of [-0.23, 0, 0.23]) k.cyl("black", stoveX + dx, 0.31, 0.065, 0.97, 0.99, { seg: 10 });
        if (pot) {
          k.cyl("steel", stoveX, 0.31, 0.13, 0.99, 1.1, { seg: 12 });
          k.cyl("steelDark", stoveX, 0.31, 0.135, 1.1, 1.115, { seg: 12 });
        }
      }
      // Spice jars and a steel tray at the back.
      for (let i = 0; i < 3; i++) k.cyl(pick(r, ["glassTop", "plasticRed", "brass"] as Mat[]), -L / 2 + 0.12 + i * 0.1, 0.1, 0.035, 0.9, 1.0, { seg: 8 });
    },
  };
}

function cabinet(z0: number, z1: number, body: Mat): Model {
  return {
    name: "overhead cabinet",
    foot: [],
    mount: [{ x0: -0.3, x1: 0.3, z0, z1 }],
    draw(k) {
      const y = k.wy;
      k.box(body, -0.3, 0.3, y, y + 0.34, z0, z1);
      k.box("black", -0.004, 0.004, y + 0.34, y + 0.344, z0 + 0.03, z1 - 0.03);
      for (const sx of [-1, 1]) k.box("chrome", sx * 0.04 - 0.008, sx * 0.04 + 0.008, y + 0.34, y + 0.355, z0 + 0.05, z0 + 0.15);
    },
  };
}

function fridge(r: R): Model {
  const W = between(r, 0.6, 0.7);
  const D = 0.64;
  const H = between(r, 1.55, 1.8);
  const mat = pick(r, ["white", "steel", "fridgeMaroon"] as Mat[]);
  return {
    name: "fridge",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D + 0.06, z1: H }],
    draw(k) {
      k.box("black", -W / 2 + 0.03, W / 2 - 0.03, 0.03, D - 0.03, 0, 0.06);
      k.box(mat, -W / 2, W / 2, 0, D, 0.06, H);
      const split = H * 0.7;
      k.box("black", -W / 2 + 0.01, W / 2 - 0.01, D, D + 0.005, split - 0.006, split + 0.006);
      k.box("chrome", W / 2 - 0.08, W / 2 - 0.06, D + 0.005, D + 0.04, split - 0.5, split - 0.08);
      k.box("chrome", W / 2 - 0.08, W / 2 - 0.06, D + 0.005, D + 0.04, split + 0.08, split + 0.3);
      k.box("chrome", -0.06, 0.06, D, D + 0.006, split + 0.04, split + 0.07);
    },
  };
}

function gasCylinder(r: R): Model {
  const mat = pick(r, ["gasGreen", "gasRed"] as Mat[]);
  return {
    name: "gas cylinder",
    foot: [{ x0: -0.17, x1: 0.17, y0: 0, y1: 0.34, z1: 0.72 }],
    draw(k) {
      k.cyl(mat, 0, 0.17, 0.15, 0, 0.05, { seg: 12 });
      k.cyl(mat, 0, 0.17, 0.16, 0.05, 0.55, { seg: 14 });
      k.cyl(mat, 0, 0.17, 0.16, 0.55, 0.64, { taper: 0.55, seg: 14 });
      k.cyl("chrome", 0, 0.17, 0.025, 0.64, 0.7, { seg: 8 });
      k.cyl(mat, 0, 0.17, 0.09, 0.64, 0.72, { seg: 12 });
      k.rodY("black", 0.05, 0.17, 0.42, 0.68, 0.01, { seg: 6 });
    },
  };
}

/** Centred on its origin. */
function diningTable(r: R, W: number, D: number, wood: Mat): Model {
  const runner = r() < 0.5;
  return {
    name: `dining table ${W.toFixed(1)} m`,
    foot: [{ x0: -W / 2, x1: W / 2, y0: -D / 2, y1: D / 2, z1: 0.85 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.box(wood, sx * (W / 2 - 0.07) - 0.03, sx * (W / 2 - 0.07) + 0.03, sy * (D / 2 - 0.07) - 0.03, sy * (D / 2 - 0.07) + 0.03, 0, 0.72);
      k.box(wood, -W / 2 + 0.06, W / 2 - 0.06, -D / 2 + 0.06, D / 2 - 0.06, 0.64, 0.72);
      k.box(wood, -W / 2, W / 2, -D / 2, D / 2, 0.72, 0.76);
      if (runner) k.box("fabricCream", -W / 2 + 0.15, W / 2 - 0.15, -0.16, 0.16, 0.76, 0.765);
      k.cyl("steel", 0, 0, 0.16, 0.765, 0.8, { taper: 1.3, seg: 12 });
      k.cyl("plasticWhite", W / 2 - 0.25, 0.05, 0.05, 0.765, 0.85, { seg: 8 });
    },
  };
}

function diningChair(wood: Mat, seat: Mat): Model {
  return {
    name: "chair",
    foot: [{ x0: -0.23, x1: 0.23, y0: 0, y1: 0.46, z1: 0.96 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.03, 0.43]) k.box(wood, sx * 0.2 - 0.02, sx * 0.2 + 0.02, y - 0.02, y + 0.02, 0, 0.44);
      k.box(wood, -0.23, 0.23, 0, 0.46, 0.42, 0.46);
      k.box(seat, -0.21, 0.21, 0.04, 0.44, 0.46, 0.5);
      for (const sx of [-1, 1]) k.box(wood, sx * 0.2 - 0.02, sx * 0.2 + 0.02, 0.01, 0.05, 0.46, 0.96);
      k.box(wood, -0.2, 0.2, 0.015, 0.045, 0.62, 0.94);
    },
  };
}

function sideboard(r: R, wood: Mat): Model {
  const W = between(r, 1.2, 1.6);
  const D = 0.45;
  const H = between(r, 0.8, 0.9);
  return {
    name: "sideboard",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H + 0.3 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.05, D - 0.05]) k.box(wood, sx * (W / 2 - 0.05) - 0.025, sx * (W / 2 - 0.05) + 0.025, y - 0.025, y + 0.025, 0, 0.12);
      k.box(wood, -W / 2, W / 2, 0, D, 0.12, H);
      k.box("woodDark", -W / 2 + 0.03, W / 2 - 0.03, D, D + 0.004, H - 0.2, H - 0.19);
      for (const x of [-W / 4, W / 4]) k.box("woodDark", x - 0.005, x + 0.005, D, D + 0.004, 0.16, H - 0.22);
      for (const x of [-W / 4, 0, W / 4]) k.box("brass", x - 0.04, x + 0.04, D, D + 0.012, H - 0.12, H - 0.1);
      k.cyl("brass", -W / 2 + 0.2, D / 2, 0.08, H, H + 0.28, { taper: 0.5, seg: 12 });
      k.cyl("ceramic", W / 2 - 0.25, D / 2, 0.15, H, H + 0.03, { taper: 1.3, seg: 14 });
    },
  };
}

function wc(): Model {
  return {
    name: "WC",
    foot: [{ x0: -0.22, x1: 0.22, y0: 0, y1: 0.72, z1: 0.84 }],
    draw(k) {
      k.box("ceramic", -0.2, 0.2, 0, 0.18, 0.38, 0.8);
      k.box("ceramic", -0.21, 0.21, -0.005, 0.19, 0.8, 0.83);
      k.cyl("chrome", 0, 0.09, 0.03, 0.83, 0.84, { seg: 10 });
      k.cyl("ceramic", 0, 0.43, 0.14, 0, 0.3, { taper: 1.25, ry: 0.18, seg: 14 });
      k.cyl("ceramic", 0, 0.45, 0.19, 0.3, 0.4, { ry: 0.26, seg: 16 });
      k.cyl("basinGrey", 0, 0.45, 0.2, 0.4, 0.42, { ry: 0.27, seg: 16 });
    },
  };
}

function muslimShower(): Model {
  return {
    name: "hand shower",
    foot: [],
    mount: [{ x0: -0.05, x1: 0.05, z0: 0.5, z1: 0.68 }],
    draw(k) {
      k.box("chrome", -0.03, 0.03, k.wy, k.wy + 0.04, 0.6, 0.66);
      k.cyl("chrome", 0, k.wy + 0.05, 0.02, 0.5, 0.65, { seg: 8 });
    },
  };
}

function basin(): Model {
  return {
    name: "wash basin",
    foot: [{ x0: -0.27, x1: 0.27, y0: 0, y1: 0.46, z1: 0.98 }],
    draw(k) {
      k.cyl("ceramic", 0, 0.2, 0.1, 0, 0.74, { taper: 1.3, seg: 12 });
      k.box("ceramic", -0.26, 0.26, 0, 0.45, 0.74, 0.87);
      k.box("basinGrey", -0.2, 0.2, 0.09, 0.38, 0.8, 0.874);
      k.cyl("chrome", 0, 0.05, 0.016, 0.87, 0.98, { seg: 8 });
      k.rodY("chrome", 0, 0.05, 0.17, 0.97, 0.011, { seg: 6 });
    },
  };
}

function bathMirror(): Model {
  return {
    name: "mirror",
    foot: [],
    mount: [{ x0: -0.26, x1: 0.26, z0: 1.12, z1: 1.78 }],
    draw(k) {
      k.box("white", -0.26, 0.26, k.wy, k.wy + 0.12, 1.12, 1.15);
      k.box("woodDark", -0.25, 0.25, k.wy, k.wy + 0.02, 1.2, 1.78);
      k.box("mirror", -0.22, 0.22, k.wy + 0.02, k.wy + 0.026, 1.23, 1.75);
    },
  };
}

function bucketLota(r: R): Model {
  const bucket = pick(r, PLASTICS.concat(["plasticRed"]));
  const lota = pick(r, ["plasticGreen", "plasticRed", "plasticBlue", "brass"] as Mat[]);
  return {
    name: "bucket + lota",
    foot: [{ x0: -0.32, x1: 0.3, y0: 0, y1: 0.38, z1: 0.36 }],
    draw(k) {
      k.cyl(bucket, -0.13, 0.19, 0.145, 0, 0.32, { taper: 1.2, seg: 14 });
      k.cyl("water", -0.13, 0.19, 0.165, 0.26, 0.27, { seg: 14 });
      k.rodX("steelDark", -0.3, 0.04, 0.19, 0.34, 0.006, { seg: 4 });
      k.ball(lota, 0.18, 0.19, 0.1, 0.09, 0.09, 0.085);
      k.cyl(lota, 0.18, 0.19, 0.04, 0.16, 0.24, { taper: 1.3, seg: 10 });
      k.rodX(lota, 0.22, 0.3, 0.19, 0.14, 0.012, { pitch: 0.6, seg: 6 });
    },
  };
}

function peerhi(r: R): Model {
  const mat = pick(r, PLASTICS);
  return {
    name: "low stool (peerhi)",
    foot: [{ x0: -0.18, x1: 0.18, y0: 0, y1: 0.3, z1: 0.22 }],
    draw(k) {
      k.box(mat, -0.17, 0.17, 0.02, 0.28, 0.18, 0.22);
      for (const sx of [-1, 1]) k.box(mat, sx * 0.15 - 0.02, sx * 0.15 + 0.02, 0.02, 0.28, 0, 0.18);
    },
  };
}

function rack(r: R): Model {
  const W = between(r, 0.8, 1.0);
  const D = 0.4;
  const H = between(r, 1.7, 1.9);
  const levels = [0.1, 0.52, 0.94, 1.36, H - 0.03];
  const fill = Array.from({ length: 12 }, () => r());
  return {
    name: "steel rack",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.02, D - 0.02]) k.box("steel", sx * (W / 2 - 0.02) - 0.015, sx * (W / 2 - 0.02) + 0.015, y - 0.015, y + 0.015, 0, H);
      levels.forEach((z, i) => {
        k.box("steel", -W / 2, W / 2, 0, D, z, z + 0.02);
        if (i === levels.length - 1) return;
        let x = -W / 2 + 0.04;
        for (let j = 0; j < 3; j++) {
          const f = fill[(i * 3 + j) % fill.length];
          const w = 0.14 + f * 0.16;
          if (x + w > W / 2 - 0.04) break;
          if (f < 0.55) k.box(f < 0.3 ? "cardboard" : "plasticBlue", x, x + w, 0.04, D - 0.06, z + 0.02, z + 0.14 + f * 0.2);
          else k.cyl(f < 0.8 ? "glassTop" : "plasticRed", x + w / 2, D / 2, Math.min(w / 2, 0.08), z + 0.02, z + 0.22, { seg: 10 });
          x += w + 0.04;
        }
      });
    },
  };
}

function trunk(r: R): Model {
  const W = between(r, 0.8, 1.0);
  const D = between(r, 0.45, 0.55);
  const H = between(r, 0.4, 0.48);
  const mat = pick(r, ["trunkBlue", "trunkGreen", "trunkMaroon"] as Mat[]);
  const second = r() < 0.5 ? pick(r, ["trunkBlue", "trunkGreen", "trunkMaroon"] as Mat[]) : null;
  const top = second ? H + 0.36 : H;
  return {
    name: second ? "two trunks (peti)" : "trunk (peti)",
    foot: [{ x0: -W / 2 - 0.02, x1: W / 2 + 0.02, y0: 0, y1: D + 0.02, z1: top + 0.02 }],
    draw(k) {
      const one = (m: Mat, w: number, d: number, z0: number, h: number) => {
        k.box(m, -w / 2, w / 2, 0, d, z0, z0 + h);
        k.box("steelDark", -w / 2 - 0.005, w / 2 + 0.005, -0.005, d + 0.005, z0 + h - 0.07, z0 + h - 0.055);
        for (const x of [-w / 3, w / 3]) k.box("brass", x - 0.03, x + 0.03, -0.005, d + 0.008, z0, z0 + h + 0.004);
        k.box("brass", -0.03, 0.03, d, d + 0.015, z0 + h - 0.12, z0 + h - 0.05);
      };
      one(mat, W, D, 0, H);
      if (second) one(second, W * 0.8, D * 0.85, H + 0.004, 0.34);
    },
  };
}

function cartons(r: R): Model {
  const n = 1 + Math.floor(r() * 3);
  const sizes = Array.from({ length: n }, (_, i) => [between(r, 0.35, 0.55) * (1 - i * 0.1), between(r, 0.3, 0.42), between(r, 0.25, 0.4)]);
  const W = Math.max(...sizes.map((s) => s[0]));
  const D = Math.max(...sizes.map((s) => s[1]));
  const top = sizes.reduce((s, x) => s + x[2], 0);
  return {
    name: `${n} carton${n > 1 ? "s" : ""}`,
    foot: [{ x0: -W / 2 - 0.03, x1: W / 2 + 0.03, y0: 0, y1: D + 0.03, z1: top }],
    draw(k) {
      let z = 0;
      for (const [w, d, h] of sizes) {
        k.box("cardboard", -w / 2, w / 2, 0, d, z, z + h, { spin: (r() - 0.5) * 0.12 });
        k.box("cushionGold", -w / 2 - 0.002, w / 2 + 0.002, d / 2 - 0.025, d / 2 + 0.025, z + h, z + h + 0.003);
        z += h;
      }
    },
  };
}

function washingMachine(r: R): Model {
  const top = pick(r, ["plasticMaroon", "plasticBlue", "plasticWhite"] as Mat[]);
  return {
    name: "twin-tub washing machine",
    foot: [{ x0: -0.4, x1: 0.4, y0: 0, y1: 0.5, z1: 0.95 }],
    draw(k) {
      k.box("plasticWhite", -0.38, 0.38, 0, 0.47, 0.04, 0.88);
      k.box("black", -0.35, 0.35, 0.03, 0.44, 0, 0.04);
      k.box(top, -0.39, 0.39, 0, 0.48, 0.88, 0.91);
      k.box(top, -0.38, 0.38, 0, 0.1, 0.91, 0.95);
      for (const x of [-0.25, 0.08]) k.cyl("steelDark", x, 0.06, 0.02, 0.91, 0.94, { seg: 8 });
    },
  };
}

function shoeRack(r: R, wood: Mat): Model {
  const W = between(r, 0.75, 0.95);
  const D = 0.32;
  const H = between(r, 0.8, 0.95);
  const shoes: Mat[] = ["black", "woodDark", "plasticMaroon", "fabricNavy", "woodMid"];
  return {
    name: "shoe rack",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H + 0.1 }],
    draw(k) {
      for (const sx of [-1, 1]) k.box(wood, sx * W / 2 - (sx > 0 ? 0.03 : 0), sx * W / 2 + (sx < 0 ? 0.03 : 0), 0, D, 0, H);
      k.box(wood, -W / 2, W / 2, 0, 0.02, 0, H);
      const shelves = [0.04, H * 0.36, H * 0.68, H - 0.03];
      for (const z of shelves) k.box(wood, -W / 2 + 0.03, W / 2 - 0.03, 0, D, z - 0.02, z + 0.01);
      shelves.slice(0, 3).forEach((z, i) => {
        for (let x = -W / 2 + 0.08, j = 0; x < W / 2 - 0.12; x += 0.2, j++) {
          const m = shoes[(i * 3 + j) % shoes.length];
          k.box(m, x, x + 0.09, 0.04, 0.3, z + 0.01, z + 0.09);
          k.box(m, x + 0.1, x + 0.19, 0.04, 0.3, z + 0.01, z + 0.09);
        }
      });
      k.box("brass", -0.08, 0.08, 0.1, 0.2, H, H + 0.08);
    },
  };
}

function consoleTable(r: R, wood: Mat): Model {
  const W = between(r, 0.9, 1.15);
  const D = 0.35;
  const H = between(r, 0.76, 0.84);
  return {
    name: "console table",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: H + 0.35 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.04, D - 0.04]) k.box(wood, sx * (W / 2 - 0.04) - 0.02, sx * (W / 2 - 0.04) + 0.02, y - 0.02, y + 0.02, 0, H - 0.03);
      k.box(wood, -W / 2 + 0.02, W / 2 - 0.02, 0.02, D - 0.02, H - 0.15, H - 0.03);
      k.box("brass", -0.05, 0.05, D - 0.02, D - 0.005, H - 0.1, H - 0.08);
      k.box(wood, -W / 2, W / 2, 0, D, H - 0.03, H);
      k.cyl("potGreen", -W / 2 + 0.18, D / 2, 0.06, H, H + 0.3, { taper: 0.6, seg: 10 });
      k.box("woodDark", W / 2 - 0.3, W / 2 - 0.1, 0.06, 0.08, H, H + 0.25, { tilt: 0.2 });
    },
  };
}

function wallMirror(): Model {
  return {
    name: "wall mirror",
    foot: [],
    mount: [{ x0: -0.32, x1: 0.32, z0: 1.15, z1: 1.85 }],
    draw(k) {
      k.box("brass", -0.32, 0.32, k.wy, k.wy + 0.03, 1.15, 1.85);
      k.box("mirror", -0.27, 0.27, k.wy + 0.03, k.wy + 0.036, 1.2, 1.8);
    },
  };
}

function wickerChair(r: R): Model {
  const fab = pick(r, ACCENTS);
  return {
    name: "cane chair",
    foot: [{ x0: -0.34, x1: 0.34, y0: 0, y1: 0.68, z1: 0.9 }],
    draw(k) {
      k.cyl("cane", 0, 0.36, 0.26, 0, 0.38, { taper: 1.15, seg: 12 });
      k.cyl(fab, 0, 0.36, 0.29, 0.38, 0.46, { seg: 14 });
      k.box("cane", -0.17, 0.17, 0.02, 0.09, 0.4, 0.9, { tilt: 0.12 });
      for (const sx of [-1, 1]) k.box("cane", -0.1, 0.1, 0.0, 0.07, 0.4, 0.82, { spin: sx * -0.75, tilt: 0.12 });
      for (const sx of [-1, 1]) k.box("cane", sx * 0.255 - 0.08, sx * 0.255 + 0.08, 0.1, 0.17, 0.4, 0.75, { spin: sx * -0.75, tilt: 0.1 });
    },
  };
}

/** Centred on its origin. */
function teaTable(r: R): Model {
  const R0 = between(r, 0.26, 0.32);
  const wood = pick(r, ["cane", "woodMid", "woodDark"] as Mat[]);
  return {
    name: "tea table",
    foot: [{ x0: -R0, x1: R0, y0: -R0, y1: R0, z1: 0.62 }],
    draw(k) {
      k.cyl(wood, 0, 0, R0 * 0.6, 0, 0.03, { seg: 12 });
      k.cyl(wood, 0, 0, 0.04, 0.03, 0.53, { seg: 8 });
      k.cyl(wood, 0, 0, R0, 0.53, 0.56, { seg: 16 });
      k.cyl("ceramic", -0.06, 0.03, 0.06, 0.56, 0.66, { taper: 0.8, seg: 10 });
      k.cyl("ceramic", 0.1, -0.06, 0.035, 0.56, 0.61, { seg: 8 });
    },
  };
}

function charpai(r: R): Model {
  const W = between(r, 1.75, 1.95);
  const D = between(r, 0.88, 1.0);
  const leg = pick(r, ["lacquerRed", "lacquerGreen", "lacquerYellow", "woodMid"] as Mat[]);
  const band: Mat = leg === "woodMid" ? "woodDark" : "lacquerYellow";
  const pillow = r() < 0.5;
  return {
    name: "charpai",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: pillow ? 0.58 : 0.52 }],
    draw(k) {
      for (const sx of [-1, 1])
        for (const y of [0.05, D - 0.05]) {
          const x = sx * (W / 2 - 0.05);
          k.cyl(leg, x, y, 0.045, 0, 0.5, { taper: 0.8, seg: 8 });
          k.cyl(band === leg ? "woodDark" : band, x, y, 0.048, 0.2, 0.25, { seg: 8 });
        }
      for (const y of [0.05, D - 0.05]) k.rodX("woodMid", -W / 2 + 0.05, W / 2 - 0.05, y, 0.4, 0.035, { seg: 8 });
      for (const sx of [-1, 1]) k.rodY("woodMid", sx * (W / 2 - 0.05), 0.05, D - 0.05, 0.4, 0.035, { seg: 8 });
      k.box("jute", -W / 2 + 0.08, W / 2 - 0.08, 0.08, D - 0.08, 0.38, 0.415);
      for (let i = 1; i < 6; i++) {
        const x = -W / 2 + 0.08 + ((W - 0.16) * i) / 6;
        k.box("juteDark", x - 0.03, x + 0.03, 0.08, D - 0.08, 0.415, 0.418);
      }
      if (pillow) k.box(pick(r, SHEETS), -W / 2 + 0.12, -W / 2 + 0.5, 0.2, D - 0.2, 0.418, 0.56, { pitch: -0.15 });
    },
  };
}

function takht(r: R): Model {
  const W = between(r, 1.8, 2.0);
  const D = between(r, 1.15, 1.35);
  const wood = pick(r, WOODS);
  const [border, field] = pick(r, RUGS);
  const bolster = pick(r, SOFA_FABRICS);
  return {
    name: "takht",
    foot: [{ x0: -W / 2, x1: W / 2, y0: 0, y1: D, z1: 0.68 }],
    draw(k) {
      for (const sx of [-1, 1]) for (const y of [0.06, D - 0.06]) k.box(wood, sx * (W / 2 - 0.06) - 0.05, sx * (W / 2 - 0.06) + 0.05, y - 0.05, y + 0.05, 0, 0.36);
      k.box(wood, -W / 2, W / 2, 0, D, 0.34, 0.44);
      k.box(border, -W / 2 + 0.03, W / 2 - 0.03, 0.03, D - 0.03, 0.44, 0.46);
      k.box(field, -W / 2 + 0.15, W / 2 - 0.15, 0.15, D - 0.15, 0.46, 0.464);
      k.rodX(bolster, -W / 2 + 0.15, -0.05, 0.14, 0.56, 0.1, { seg: 12 });
      k.rodX(bolster, 0.05, W / 2 - 0.15, 0.14, 0.56, 0.1, { seg: 12 });
    },
  };
}

function plasticChair(r: R): Model {
  const mat = pick(r, PLASTICS);
  return {
    name: "plastic chair",
    foot: [{ x0: -0.29, x1: 0.29, y0: 0, y1: 0.56, z1: 0.9 }],
    draw(k) {
      for (const sx of [-1, 1])
        for (const y of [0.06, 0.5]) k.box(mat, sx * 0.23 - 0.025, sx * 0.23 + 0.025, y - 0.025, y + 0.025, 0, 0.43, { pitch: sx * 0.06, tilt: (y < 0.2 ? 1 : -1) * 0.06 });
      k.box(mat, -0.24, 0.24, 0.04, 0.52, 0.41, 0.45);
      k.box(mat, -0.23, 0.23, 0.0, 0.05, 0.45, 0.9, { tilt: 0.14 });
      for (const sx of [-1, 1]) k.box(mat, sx * 0.25 - 0.03, sx * 0.25 + 0.03, 0.04, 0.5, 0.62, 0.65);
      for (const sx of [-1, 1]) k.box(mat, sx * 0.25 - 0.02, sx * 0.25 + 0.02, 0.44, 0.48, 0.45, 0.64);
    },
  };
}

/** Floor cushion with a bolster: low enough to sit under a glazed wall's 0.3 m sill. */
function gaddi(r: R): Model {
  const fab = pick(r, SOFA_FABRICS);
  const bolster = pick(r, ACCENTS);
  return {
    name: "floor cushion (gaddi)",
    foot: [{ x0: -0.36, x1: 0.36, y0: 0, y1: 0.72, z1: 0.27 }],
    draw(k) {
      k.box(fab, -0.35, 0.35, 0.02, 0.72, 0, 0.13);
      k.box(bolster, -0.3, 0.3, 0.05, 0.69, 0.13, 0.135);
      k.rodX(bolster, -0.33, 0.33, 0.1, 0.2, 0.07, { seg: 10 });
    },
  };
}

/** Low brass tray on a folding stand, with a tea glass. */
function brassTray(): Model {
  return {
    name: "brass tray table",
    foot: [{ x0: -0.3, x1: 0.3, y0: 0, y1: 0.6, z1: 0.29 }],
    draw(k) {
      for (const sx of [-1, 1]) k.box("woodDark", -0.2, 0.2, 0.28, 0.32, 0, 0.24, { spin: sx * 0.7 });
      k.cyl("brass", 0, 0.3, 0.3, 0.24, 0.26, { seg: 18 });
      k.cyl("glassTop", 0.08, 0.26, 0.03, 0.26, 0.29, { seg: 8 });
    },
  };
}

// ---------------------------------------------------------------- placement

interface At {
  o: Pt;
  u: Pt;
  side?: number;
  t?: number;
}

type Pose = [number, number, number];

interface Extra {
  m: Model | Model[];
  at: Pose[];
  need?: boolean;
}

interface Check {
  feet: Placed[];
  uses: WallUse[];
}

function faceAt(s: Side, t: number): number {
  return s.cover.find((c) => t >= c.t0 - 1e-6 && t <= c.t1 + 1e-6)?.face ?? s.d - WALL_MARGIN;
}

function check(c: Ctx, m: Model, at: At): Check | null {
  const feet: Placed[] = [];
  for (const f of m.foot) {
    const poly = rectPoly(at.o, at.u, f.x0, f.x1, f.y0, f.y1);
    const p: Placed = { poly, z0: f.z0 ?? 0, z1: f.z1, flat: !!f.flat };
    if (!insidePoly(poly, c.inset)) return null;
    // Only against what is already placed: a piece's own footprints may touch each other.
    for (const g of c.feet) {
      if (p.flat !== g.flat) continue;
      if (!p.flat && (p.z0 >= g.z1 || g.z0 >= p.z1)) continue;
      if (overlaps(poly, g.poly, p.flat ? 0 : GAP)) return null;
    }
    if (!p.flat) {
      if (p.z0 < HEADROOM) for (const cl of c.clear) if (polySegDist(poly, cl.a, cl.b) <= cl.r) return null;
      for (const z of c.zones) {
        if (z.door ? p.z0 >= z.head : p.z1 <= z.sill || p.z0 >= z.head) continue;
        if (overlaps(poly, z.poly, 0)) return null;
      }
    }
    feet.push(p);
  }
  const uses: WallUse[] = [];
  if (at.side !== undefined && at.t !== undefined) {
    const s = c.sides[at.side];
    const t = at.t;
    for (const mt of m.mount ?? []) {
      const u: WallUse = { side: at.side, t0: t + mt.x0, t1: t + mt.x1, z0: mt.z0, z1: mt.z1, mount: true };
      if (u.t0 < s.a || u.t1 > s.b) return null;
      if (!s.cover.some((cv) => cv.t0 <= u.t0 && cv.t1 >= u.t1 && cv.height >= u.z1 + 0.05)) return null;
      if (s.holes.some((h) => h.t0 < u.t1 + 0.05 && h.t1 > u.t0 - 0.05)) return null;
      for (const o of c.uses.concat(uses)) {
        if (o.side === u.side && o.t0 < u.t1 + GAP && o.t1 > u.t0 - GAP && o.z0 < u.z1 && o.z1 > u.z0) return null;
      }
      uses.push(u);
    }
    // Standing against the wall: keep hung things above or beside it.
    for (const f of m.foot) {
      if (f.flat || f.y0 > 0.05) continue;
      const u: WallUse = { side: at.side, t0: t + f.x0, t1: t + f.x1, z0: f.z0 ?? 0, z1: f.z1, mount: false };
      for (const o of c.uses) if (o.mount && o.side === u.side && o.t0 < u.t1 + GAP && o.t1 > u.t0 - GAP && o.z0 < u.z1 && o.z1 > u.z0) return null;
      uses.push(u);
    }
  } else if (m.mount?.length) return null;
  return { feet, uses };
}

function wyOf(c: Ctx, at: At): number {
  if (at.side === undefined || at.t === undefined) return 0;
  const s = c.sides[at.side];
  return faceAt(s, at.t) - s.d;
}

function extentOf(m: Model): [number, number] {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const f of m.foot) {
    x0 = Math.min(x0, f.x0);
    x1 = Math.max(x1, f.x1);
  }
  for (const f of m.mount ?? []) {
    x0 = Math.min(x0, f.x0);
    x1 = Math.max(x1, f.x1);
  }
  return [x0, x1];
}

interface Anchor {
  span: [number, number];
  make: (at: At) => Model;
}

/**
 * Tries `tries` poses for the anchor; for each that fits, adds the extras (each at its first pose that fits).
 * Commits only when every needed extra and at least `minExtras` optional ones fit. Returns the anchor pose.
 */
function group(c: Ctx, anchor: Model | Anchor, extras: Extra[], pose: (span: [number, number]) => At | null, tries: number, minExtras = 0): At | null {
  const span = "make" in anchor ? anchor.span : extentOf(anchor);
  for (let i = 0; i < tries; i++) {
    const at = pose(span);
    if (!at) continue;
    const m = "make" in anchor ? anchor.make(at) : anchor;
    const first = check(c, m, at);
    if (!first) continue;
    const nFeet = c.feet.length;
    const nUses = c.uses.length;
    const done: { m: Model; at: At }[] = [{ m, at }];
    c.feet.push(...first.feet);
    c.uses.push(...first.uses);
    let ok = true;
    let optional = 0;
    for (const e of extras) {
      let hit = false;
      for (const em of Array.isArray(e.m) ? e.m : [e.m]) {
        for (const [dx, dy, rot] of e.at) {
          const n = left(at.u);
          const a2: At = { o: add(add(at.o, at.u, dx), n, dy), u: rot ? turn(at.u, rot) : at.u };
          if (!rot && Math.abs(dy) < 1e-9 && at.side !== undefined && at.t !== undefined) {
            a2.side = at.side;
            a2.t = at.t + dx;
          }
          const res = check(c, em, a2);
          if (!res) continue;
          c.feet.push(...res.feet);
          c.uses.push(...res.uses);
          done.push({ m: em, at: a2 });
          hit = true;
          break;
        }
        if (hit) break;
      }
      if (hit && !e.need) optional++;
      if (!hit && e.need) {
        ok = false;
        break;
      }
    }
    if (ok && optional >= minExtras) {
      let fi = nFeet;
      let ui = nUses;
      for (const d of done) {
        d.m.draw(new Kit(c.parts, d.at.o, d.at.u, wyOf(c, d.at)));
        const nf = d.m.foot.length;
        const uses: WallUse[] = [];
        const nu = d.at.side !== undefined ? (d.m.mount?.length ?? 0) + d.m.foot.filter((f) => !f.flat && f.y0 <= 0.05).length : 0;
        for (let j = 0; j < nu; j++) uses.push(c.uses[ui + j]);
        c.items.push({ room: c.index, name: d.m.name, feet: c.feet.slice(fi, fi + nf), uses });
        fi += nf;
        ui += nu;
        if (d.m.glow) {
          const g = d.m.glow;
          const p = add(add(d.at.o, d.at.u, g[0]), left(d.at.u), g[1]);
          c.lights.push({ at: [p[0], p[1], g[2]], intensity: 1.8, rank: LIGHT_RANK[c.room.kind] + 0.5 });
        }
      }
      return at;
    }
    c.feet.length = nFeet;
    c.uses.length = nUses;
  }
  return null;
}

interface WallOpt {
  corner?: boolean;
  /** Weight per side (0 = never). */
  prefer?: (s: Side, k: number) => number;
}

/** A pose backed onto a wall: the footprint's back on the inset line, wholly in front of a wall. */
function wallPose(c: Ctx, opt: WallOpt = {}) {
  return (span: [number, number]): At | null => {
    const opts: { k: number; lo: number; hi: number; w: number }[] = [];
    c.sides.forEach((s, k) => {
      const pw = opt.prefer ? opt.prefer(s, k) : 1;
      if (pw <= 0) return;
      for (const cv of s.cover) {
        const lo = Math.max(cv.t0, s.a) - span[0];
        const hi = Math.min(cv.t1, s.b) - span[1];
        if (hi >= lo) opts.push({ k, lo, hi, w: pw * (hi - lo + 0.3) });
      }
    });
    if (!opts.length) return null;
    let x = c.r() * opts.reduce((s, o) => s + o.w, 0);
    let o = opts[0];
    for (const it of opts) {
      o = it;
      if ((x -= it.w) <= 0) break;
    }
    const t = opt.corner ? (c.r() < 0.5 ? o.lo + c.r() * 0.05 : o.hi - c.r() * 0.05) : between(c.r, o.lo, o.hi);
    const s = c.sides[o.k];
    return { o: add(add(s.p, s.u, t), s.n, s.d), u: s.u, side: o.k, t };
  };
}

/** A free pose anywhere in the room, square to one of its walls (or at any angle when `loose`). */
function middlePose(c: Ctx, loose = false) {
  const xs = c.inset.map((p) => p[0]);
  const ys = c.inset.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return (): At | null => {
    const p: Pt = [between(c.r, x0, x1), between(c.r, y0, y1)];
    if (!pointInPolygon(p, c.inset)) return null;
    const s = pick(c.r, c.sides);
    const a = loose ? c.r() * Math.PI * 2 : Math.floor(c.r() * 4) * HALF_PI;
    return { o: p, u: turn(s.u, a) };
  };
}

const place = (c: Ctx, m: Model, opt: WallOpt = {}, tries = 40) => group(c, m, [], wallPose(c, opt), tries);

/** Chairs round a centred table: back `back` m from the table edge, facing in. */
function chairsRound(W: number, D: number, back: number, ends: boolean, perSide: number): Pose[][] {
  const poses: Pose[][] = [];
  for (let i = 0; i < perSide; i++) {
    const x = perSide === 1 ? 0 : -W / 2 + (W * (i + 0.5)) / perSide;
    poses.push([[x, -(D / 2 + back), 0]]);
    poses.push([[-x, D / 2 + back, Math.PI]]);
  }
  if (ends) {
    poses.push([[-(W / 2 + back), 0, -HALF_PI]]);
    poses.push([[W / 2 + back, 0, HALF_PI]]);
  }
  return poses;
}

// ---------------------------------------------------------------- recipes

function living(c: Ctx) {
  const r = c.r;
  const fab = pick(r, SOFA_FABRICS);
  const wood = pick(r, WOODS);
  const accent = pick(r, ACCENTS);
  const woodArms = r() < 0.45;
  let sofaAt: At | null = null;
  for (const seats of [3, 2]) {
    const s = sofa(r, seats, fab, wood, accent, woodArms);
    const [sx0, sx1] = extentOf(s);
    const sW = sx1 - sx0;
    const chair = sofa(r, 1, fab, wood, accent, woodArms);
    const cW = extentOf(chair)[1] * 2;
    const cD = chair.foot[0].y1;
    const table = centreTable(r, wood);
    const tW = table.foot[0].x1 * 2;
    const tD = table.foot[0].y1 * 2;
    const ty = 0.85 + between(r, 0.38, 0.48) + tD / 2;
    const gap = 0.32;
    const xL = -(tW / 2 + gap + cD);
    const far = ty + tD / 2 + gap + cD;
    sofaAt = group(
      c,
      s,
      [
        { m: table, at: [[0, ty, 0]], need: true },
        { m: chair, at: [[xL, ty, -HALF_PI], [-cW / 2 - 0.1, far, Math.PI]] },
        { m: chair, at: [[-xL, ty, HALF_PI], [cW / 2 + 0.1, far, Math.PI]] },
        { m: sideTable(r, wood, true), at: [[sW / 2 + 0.04 + 0.24, 0, 0], [-(sW / 2 + 0.04 + 0.24), 0, 0]] },
        { m: [rug(r, tW + 1.3, tD + 1.1), rug(r, tW + 0.7, tD + 0.7)], at: [[0, ty, 0]] },
      ],
      wallPose(c),
      80,
    );
    if (sofaAt) break;
  }
  if (sofaAt) {
    // TV on the wall the sofa faces, square on to it where possible.
    const face = left(sofaAt.u);
    const centre = sofaAt.o;
    const tv = tvConsole(r, wood, between(r, 0.95, 1.05));
    const [x0, x1] = extentOf(tv);
    const facing = c.sides.map((s, k) => ({ s, k })).filter(({ s }) => dot(s.n, face) < -0.9);
    group(
      c,
      tv,
      [],
      () => {
        const f = facing.length && c.r() < 0.8 ? pick(c.r, facing) : null;
        if (!f) return wallPose(c)([x0, x1]);
        const t = dot(sub(centre, f.s.p), f.s.u) + (c.r() - 0.5) * 0.8;
        return { o: add(add(f.s.p, f.s.u, t), f.s.n, f.s.d), u: f.s.u, side: f.k, t };
      },
      60,
    );
  } else {
    place(c, sofa(r, 2, fab, wood, accent, woodArms));
  }
  if (r() < 0.55) place(c, showcase(r, wood));
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) place(c, plant(r, r() < 0.4), { corner: true });
  if (r() < 0.5) place(c, clock(Math.min(2.05, c.wallTop - 0.4)));
}

function bedroom(c: Ctx) {
  const r = c.r;
  const wood = pick(r, WOODS);
  const lampSide = r() < 0.5 ? 1 : -1;
  // The biggest bed that fits: a double first, a single in a tight room.
  for (const W of [pick(r, [1.5, 1.6, 1.8]), 1.35, 1.0, 0.9]) {
    const b = bed(r, wood, W);
    const bW = extentOf(b)[1];
    const L = b.foot[1].y1;
    const sx = bW + 0.04 + 0.25;
    const at = group(
      c,
      b,
      [
        { m: sideTable(r, wood, true), at: [[lampSide * sx, 0, 0], [-lampSide * sx, 0, 0]] },
        { m: sideTable(r, wood, false), at: [[-lampSide * sx, 0, 0], [lampSide * sx, 0, 0]] },
        {
          m: [rug(r, 1.6, 0.9), rug(r, 1.2, 0.7)],
          at: [
            [0, L + 0.5, 0],
            [bW + 0.5, L * 0.55, HALF_PI],
            [-bW - 0.5, L * 0.55, HALF_PI],
          ],
        },
      ],
      wallPose(c, { prefer: (s) => (s.holes.some((h) => h.kind !== "clerestory") ? 0.5 : 2) }),
      100,
    );
    if (at) break;
  }
  place(c, almirah(r), {}, 50);
  group(c, dressingTable(r, wood), [{ m: stool(r, wood), at: [[0, 0.5, 0]] }], wallPose(c), 50);
  if (r() < 0.35) placeAny(c, plant(r), true);
}

function kitchen(c: Ctx) {
  const r = c.r;
  const body = pick(r, ["woodMid", "woodLight", "laminate", "white"] as Mat[]);
  const top = pick(r, ["counterBlack", "counterMarble"] as Mat[]);
  const cabZ0 = 1.45;
  const cabZ1 = Math.min(2.15, c.wallTop - 0.25);
  const noDoor = (s: Side) => (s.holes.some((h) => h.kind === "door") ? 0.15 : 1);
  let done = false;
  for (const L of [3.0, 2.6, 2.2, 1.8, 1.5]) {
    if (done) break;
    const make = (at: At): Model => {
      const s = c.sides[at.side ?? 0];
      const t = at.t ?? 0;
      const holes: Spot[] = s.holes.filter((h) => h.kind !== "door").map((h) => ({ x0: h.t0 - t, x1: h.t1 - t, sill: h.sill }));
      return counter(r, L, holes, body, top);
    };
    const cabs: Extra[] = [];
    if (cabZ1 - cabZ0 > 0.4) {
      const n = Math.floor(L / 0.6);
      for (let i = 0; i < n; i++) cabs.push({ m: cabinet(cabZ0, cabZ1, body), at: [[-((n * 0.6) / 2) + 0.3 + i * 0.6, 0, 0]] });
    }
    const gx = L / 2 + 0.04 + 0.17;
    done = !!group(
      c,
      { span: [-L / 2, L / 2], make },
      [{ m: gasCylinder(r), at: [[gx, 0, 0], [-gx, 0, 0]] }, ...cabs],
      wallPose(c, { prefer: noDoor }),
      L > 2 ? 40 : 60,
    );
  }
  place(c, fridge(r), {}, 50);
  if (!c.items.some((it) => it.room === c.index && it.name === "gas cylinder")) place(c, gasCylinder(r), { corner: true });
  if (c.area >= 11) {
    const wood = pick(r, WOODS);
    const seat = pick(r, SOFA_FABRICS);
    const ch = diningChair(wood, seat);
    const extras = chairsRound(1.0, 0.7, 0.5, true, 1).map((at) => ({ m: ch, at }));
    group(c, diningTable(r, 1.0, 0.7, wood), extras, middlePose(c), 80, 2);
  }
}

function dining(c: Ctx) {
  const r = c.r;
  const wood = pick(r, WOODS);
  const seat = pick(r, SOFA_FABRICS);
  const ch = diningChair(wood, seat);
  const sizes: [number, number, number, boolean][] = [
    [1.8, 0.9, 3, false],
    [1.5, 0.9, 2, true],
    [1.2, 0.8, 2, false],
    [0.9, 0.75, 1, true],
  ];
  let table = false;
  for (const [W, D, per, ends] of sizes.slice(r() < 0.5 ? 0 : 1)) {
    const extras = chairsRound(W, D, 0.5, ends, per).map((at) => ({ m: ch, at }));
    table = !!group(c, diningTable(r, W, D, wood), extras, middlePose(c), 120, Math.max(2, extras.length - 2));
    if (table) break;
  }
  // A cramped room still gets a small table, with whatever chairs fit.
  if (!table) group(c, diningTable(r, 0.9, 0.75, wood), chairsRound(0.9, 0.75, 0.5, true, 1).map((at) => ({ m: ch, at })), middlePose(c), 150, 1);
  place(c, r() < 0.5 ? sideboard(r, wood) : showcase(r, wood), {}, 50);
  if (r() < 0.5) placeAny(c, plant(r), true);
  if (r() < 0.4) place(c, clock(Math.min(2.05, c.wallTop - 0.4)));
}

function bath(c: Ctx) {
  const r = c.r;
  group(c, wc(), [{ m: muslimShower(), at: [[0.33, 0, 0], [-0.33, 0, 0]] }], wallPose(c), 50);
  group(c, basin(), [{ m: bathMirror(), at: [[0, 0, 0]] }], wallPose(c), 50);
  place(c, bucketLota(r), {}, 50);
  if (r() < 0.4) placeAny(c, peerhi(r));
}

interface Flight {
  side: number;
  dir: 1 | -1;
  /** t where the flight starts (its low end) and how many steps from which step number. */
  t: number;
  from: number;
  count: number;
}

function stairs(c: Ctx) {
  const r = c.r;
  const H = c.ceiling ?? c.wallTop;
  const N = Math.max(8, Math.round(H / 0.175));
  const rise = H / N;
  const tread = between(r, 0.26, 0.29);
  const w = between(r, 0.85, 1.0);
  const m = c.sides.length;
  const stepFoot = (k: number, t0: number, t1: number, y0: number, y1: number, top: number): Placed => {
    const s = c.sides[k];
    const bottom = top - rise - 0.25;
    return { poly: rectPoly(add(s.p, s.n, s.d), s.u, t0, t1, y0, y1), z0: bottom >= HEADROOM ? bottom : 0, z1: top, flat: false };
  };
  // A tread is checked like any footprint; the flights are laid out so their own treads never collide.
  const fits = (p: Placed): boolean => {
    if (!insidePoly(p.poly, c.inset)) return false;
    for (const g of c.feet) {
      if (g.flat || p.z0 >= g.z1 || g.z0 >= p.z1) continue;
      if (overlaps(p.poly, g.poly, GAP)) return false;
    }
    if (p.z0 < HEADROOM) for (const cl of c.clear) if (polySegDist(p.poly, cl.a, cl.b) <= cl.r) return false;
    for (const z of c.zones) {
      if (z.door ? p.z0 >= z.head : p.z1 <= z.sill || p.z0 >= z.head) continue;
      if (overlaps(p.poly, z.poly, 0)) return false;
    }
    return true;
  };
  /** Steps k = from .. from+count-1 (top = (k+1) * rise) along side `side`, rising in direction dir from t. */
  const flightFeet = (f: Flight): Placed[] => {
    const out: Placed[] = [];
    for (let i = 0; i < f.count; i++) {
      const a = f.t + f.dir * i * tread;
      const b = a + f.dir * tread;
      out.push(stepFoot(f.side, Math.min(a, b), Math.max(a, b), 0, w, (f.from + i + 1) * rise));
    }
    return out;
  };
  let best: { flights: Flight[]; landing: Placed | null; feet: Placed[]; top: number } | null = null;
  const consider = (flights: Flight[], landing: Placed | null, feet: Placed[]) => {
    const top = Math.max(...feet.map((p) => p.z1));
    if (!best || top > best.top + 1e-6 || (Math.abs(top - best.top) < 1e-6 && r() < 0.5)) best = { flights, landing, feet, top };
  };
  c.sides.forEach((s, k) => {
    if (!s.cover.length) return;
    for (const dir of [1, -1] as const) {
      const end = dir > 0 ? s.b : s.a;
      const start = dir > 0 ? s.a : s.b;
      const room = Math.abs(end - start);
      // Straight flight ending in the corner.
      for (let n = Math.min(N, Math.floor(room / tread)); n >= 4; n--) {
        const f: Flight = { side: k, dir, t: end - dir * n * tread, from: 0, count: n };
        const feet = flightFeet(f);
        if (feet.every((p) => fits(p))) {
          consider([f], null, feet);
          break;
        }
      }
      // Flight, corner landing, then a second flight along the next wall.
      const k2 = dir > 0 ? (k + 1) % m : (k - 1 + m) % m;
      const s2 = c.sides[k2];
      if (Math.abs(dot(s.u, s2.u)) > 0.1 || !s2.cover.length) continue;
      for (let n1 = Math.min(N - 2, Math.floor((room - w) / tread)); n1 >= 3; n1--) {
        const f1: Flight = { side: k, dir, t: end - dir * (w + n1 * tread), from: 0, count: n1 };
        const feet = flightFeet(f1);
        if (!feet.every((p) => fits(p))) continue;
        const lt0 = dir > 0 ? end - w : end;
        const landing = stepFoot(k, lt0, lt0 + w, 0, w, (n1 + 1) * rise);
        if (!fits(landing)) continue;
        const t2 = dir > 0 ? s2.a + w : s2.b - w;
        const f2: Flight = { side: k2, dir, t: t2, from: n1 + 1, count: 0 };
        const all = feet.concat([landing]);
        while (f2.from + f2.count < N) {
          const a = t2 + dir * f2.count * tread;
          const b = a + dir * tread;
          if (dir > 0 ? b > s2.b : b < s2.a) break;
          const p = stepFoot(k2, Math.min(a, b), Math.max(a, b), 0, w, (f2.from + f2.count + 1) * rise);
          if (!fits(p)) break;
          all.push(p);
          f2.count++;
        }
        consider(f2.count ? [f1, f2] : [f1], landing, all);
        break;
      }
    }
  });
  const chosen = best as { flights: Flight[]; landing: Placed | null; feet: Placed[]; top: number } | null;
  if (!chosen) return;
  c.feet.push(...chosen.feet);
  const uses: WallUse[] = [];
  const draw = (k: number, t0: number, t1: number, top: number) => {
    const s = c.sides[k];
    const kit = new Kit(c.parts, add(s.p, s.n, s.d), s.u, 0);
    const bottom = top - rise - 0.25;
    kit.box("stairBody", t0, t1, 0, w, bottom >= HEADROOM ? bottom : 0, top - 0.03);
    kit.box("stairTread", t0, t1, 0, w + 0.02, top - 0.03, top);
  };
  for (const f of chosen.flights) {
    const s = c.sides[f.side];
    const kit = new Kit(c.parts, add(s.p, s.n, s.d), s.u, 0);
    for (let i = 0; i < f.count; i++) {
      const a = f.t + f.dir * i * tread;
      const b = a + f.dir * tread;
      draw(f.side, Math.min(a, b), Math.max(a, b), (f.from + i + 1) * rise);
      if (i % 3 === 0 || i === f.count - 1) kit.cyl("steel", (a + b) / 2, w - 0.05, 0.018, (f.from + i + 1) * rise, (f.from + i + 1) * rise + 0.9, { seg: 6 });
    }
    // Handrail along the pitch line, from the first post to the last.
    const a = f.t + f.dir * 0.5 * tread;
    const b = f.t + f.dir * (f.count - 0.5) * tread;
    const z0 = (f.from + 1) * rise + 0.9;
    const z1 = (f.from + f.count) * rise + 0.9;
    const run = Math.abs(b - a);
    if (run > 0.1) {
      const len = Math.hypot(run, z1 - z0);
      const mid = (a + b) / 2;
      kit.box("woodDark", mid - len / 2, mid + len / 2, w - 0.08, w - 0.02, (z0 + z1) / 2 - 0.03, (z0 + z1) / 2 + 0.03, { pitch: f.dir * Math.atan2(z1 - z0, run) });
    }
    const lo = Math.min(f.t, f.t + f.dir * f.count * tread);
    const hi = Math.max(f.t, f.t + f.dir * f.count * tread);
    uses.push({ side: f.side, t0: lo, t1: hi, z0: 0, z1: c.wallTop, mount: false });
  }
  if (chosen.landing) {
    const f = chosen.flights[0];
    const s = c.sides[f.side];
    const end = f.dir > 0 ? s.b : s.a;
    const lt0 = f.dir > 0 ? end - w : end;
    draw(f.side, lt0, lt0 + w, chosen.landing.z1);
    uses.push({ side: f.side, t0: lt0, t1: lt0 + w, z0: 0, z1: c.wallTop, mount: false });
  }
  c.uses.push(...uses);
  c.items.push({ room: c.index, name: `stairs (${chosen.feet.length} treads, top ${chosen.top.toFixed(2)} m)`, feet: chosen.feet, uses });
  // Odds and ends kept by the stairs.
  if (r() < 0.6) place(c, r() < 0.5 ? trunk(r) : cartons(r), {}, 30);
}

function store(c: Ctx) {
  const r = c.r;
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) place(c, rack(r), {}, 40);
  if (/laundry/i.test(c.room.name) || r() < 0.3) place(c, washingMachine(r), {}, 40);
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) place(c, trunk(r), {}, 40);
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) place(c, cartons(r), { corner: r() < 0.5 }, 30);
}

function hall(c: Ctx) {
  const r = c.r;
  const wood = pick(r, WOODS);
  place(c, shoeRack(r, wood), {}, 40);
  group(c, consoleTable(r, wood), [{ m: wallMirror(), at: [[0, 0, 0]] }], wallPose(c), 40);
  placeAny(c, plant(r, r() < 0.5), true);
  if (r() < 0.4) place(c, clock(Math.min(2.05, c.wallTop - 0.4)));
}

function sunspace(c: Ctx) {
  const r = c.r;
  const ch = wickerChair(r);
  const tt = teaTable(r);
  const off = tt.foot[0].x1 + 0.15 + 0.68;
  // A chair either side of the tea table, on any of its four sides.
  const around: Pose[] = [
    [-off, 0, -HALF_PI],
    [0, -off, 0],
    [off, 0, HALF_PI],
    [0, off, Math.PI],
  ];
  const set = group(c, tt, [{ m: ch, at: around }, { m: ch, at: around.slice(2).concat(around.slice(0, 2)) }], middlePose(c), 150, 1);
  if (!set) for (let i = 0; i < 2; i++) placeAny(c, ch, true);
  // Glass all round leaves little room for anything above the sill: a rug with floor seating instead.
  if (!group(c, rug(r, 2.0, 1.4), [], middlePose(c), 60)) group(c, rug(r, 1.4, 1.0), [], middlePose(c), 60);
  for (let i = 0; i < 2; i++) placeAny(c, gaddi(r), false, true, 60);
  placeAny(c, brassTray(), false, true, 60);
  for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) placeAny(c, plant(r, r() < 0.5), i < 2);
}

function verandah(c: Ctx) {
  const r = c.r;
  placeAny(c, charpai(r), false, false, 80);
  for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) placeAny(c, plasticChair(r), r() < 0.5);
  for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) placeAny(c, plant(r, r() < 0.5), r() < 0.6);
}

function courtyard(c: Ctx) {
  const r = c.r;
  placeAny(c, r() < 0.5 ? charpai(r) : takht(r), false, false, 80);
  if (r() < 0.5) for (let i = 0; i < 2; i++) group(c, plasticChair(r), [], middlePose(c, true), 40);
  for (let i = 0, n = 3 + Math.floor(r() * 3); i < n; i++) placeAny(c, plant(r, true), r() < 0.5);
}

/** Against a wall where it fits, else anywhere in the room at a loose angle. */
function placeAny(c: Ctx, m: Model, corner = false, loose = true, tries = 40) {
  return place(c, m, { corner }, tries) ?? group(c, m, [], middlePose(c, loose), tries + 20);
}

const RECIPES: Record<RoomKind, (c: Ctx) => void> = { living, bedroom, kitchen, dining, bath, stairs, store, hall, sunspace, verandah, courtyard };

const NO_FAN: Partial<Record<RoomKind, true>> = { courtyard: true, bath: true, stairs: true, store: true };
const AC_ROOMS: Partial<Record<RoomKind, true>> = { living: true, bedroom: true };
const LIGHT_RANK: Record<RoomKind, number> = {
  living: 9,
  kitchen: 8,
  dining: 7,
  bedroom: 6,
  hall: 4,
  verandah: 3,
  sunspace: 3,
  stairs: 2,
  bath: 1,
  store: 1,
  courtyard: 0,
};

function fans(c: Ctx, out: FanSpot[]) {
  if (NO_FAN[c.room.kind] || c.area < 7) return;
  const xs = c.inset.map((p) => p[0]);
  const ys = c.inset.map((p) => p[1]);
  const mid = centroid(c.inset);
  const cands: { p: Pt; score: number; z: number; ceiling: number }[] = [];
  const step = 0.2;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
      const p: Pt = [x, y];
      if (!pointInPolygon(p, c.inset)) continue;
      let edge = Infinity;
      c.inset.forEach((a, i) => (edge = Math.min(edge, pointSegDist(p, a, c.inset[(i + 1) % c.inset.length]))));
      if (edge < FAN_RADIUS + 0.15) continue;
      const ceiling = ceilingAt(c.design, c.wallTop, p);
      if (ceiling === null || ceiling - FAN_DROP < 2.3) continue;
      const z = ceiling - FAN_DROP;
      // Nothing tall under the blades (wind catcher shaft, stair flight).
      if (c.feet.some((f) => f.z1 > z - 0.35 && polySegDist(f.poly, p, p) < FAN_RADIUS + 0.1)) continue;
      cands.push({ p, z, ceiling, score: Math.min(edge, 1.6) - 0.06 * Math.hypot(x - mid[0], y - mid[1]) });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const long = Math.max(...c.sides.map((s) => s.len));
  const count = long >= 7 ? Math.max(1, Math.min(3, Math.round(long / 4.5))) : 1;
  const mat = pick(c.r, ["fanWhite", "fanWhite", "fanBrown", "fanSteel"] as Mat[]);
  const chosen: Pt[] = [];
  for (const cd of cands) {
    if (chosen.length >= count) break;
    if (chosen.some((q) => Math.hypot(q[0] - cd.p[0], q[1] - cd.p[1]) < 3)) continue;
    chosen.push(cd.p);
    out.push({ at: cd.p, z: cd.z, ceiling: cd.ceiling, mat, phase: c.r() * Math.PI * 2 });
    // Canopy and downrod stay still; the motor and blades turn (Furniture.tsx).
    const k = new Kit(c.parts, cd.p, [1, 0], 0);
    k.cyl(mat, 0, 0, 0.08, cd.ceiling - 0.07, cd.ceiling, { seg: 12 });
    k.cyl("steelDark", 0, 0, 0.014, cd.z + 0.06, cd.ceiling - 0.05, { seg: 6 });
  }
}

/** The turning part of a ceiling fan, centred on the blade plane, in its own frame. */
export function rotorParts(mat: Mat): Part[] {
  const out: Part[] = [];
  const k = new Kit(out, [0, 0], [1, 0], 0);
  k.cyl(mat, 0, 0, 0.11, -0.07, 0.06, { taper: 0.75, seg: 14 });
  k.cyl(mat, 0, 0, 0.06, -0.1, -0.07, { seg: 10 });
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    const bk = new Kit(out, [0, 0], [Math.cos(a), Math.sin(a)], 0);
    bk.box("steelDark", 0.08, 0.2, -0.02, 0.02, -0.02, 0.0);
    bk.box(mat, 0.17, FAN_RADIUS, -0.055, 0.055, -0.016, -0.006, { tilt: 0.14 });
  }
  return out;
}

function roomCtx(design: PassiveDesign, clear: Clearance[], index: number, seed: number, towers: Placed[], out: FurnitureLayout): Ctx {
  const room = design.rooms[index];
  const sides = sidesOf(design, room);
  const inset = sides.map((s) => add(add(s.p, s.u, s.a), s.n, s.d));
  let wallTop = Infinity;
  for (const s of sides) for (const cv of s.cover) wallTop = Math.min(wallTop, cv.height);
  if (!Number.isFinite(wallTop)) wallTop = 3;
  const ceiling = room.kind === "courtyard" ? null : ceilingAt(design, wallTop, centroid(room.poly));
  const zones: Zone[] = [];
  for (const s of sides) {
    for (const h of s.holes) {
      const door = h.kind === "door";
      const poly = door ? rectPoly(s.p, s.u, h.t0 - 0.1, h.t1 + 0.1, h.face - 0.05, h.face + 1.0) : rectPoly(s.p, s.u, h.t0 - 0.05, h.t1 + 0.05, h.face - 0.05, h.face + 0.65);
      zones.push({ poly, door, sill: h.sill, head: h.head });
    }
  }
  const mix = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0;
  return {
    design,
    room,
    index,
    r: seeded(mix),
    sides,
    inset,
    area: Math.abs(polygonArea(room.poly)),
    ceiling,
    wallTop: Math.min(wallTop, ceiling ?? wallTop),
    clear,
    zones,
    feet: towers.filter((t) => t.poly.some((p) => pointInPolygon(p, room.poly)) || pointInPolygon(centroid(t.poly), room.poly)),
    uses: [],
    parts: out.parts,
    items: out.items,
    lights: [],
  };
}

/** Furnishes every room of a design. Same design, clearances and seed give the same layout. */
export function layoutFurniture(design: PassiveDesign, clear: Clearance[], seed: number): FurnitureLayout {
  const out: FurnitureLayout = { parts: [], fans: [], lights: [], items: [] };
  const towers = towerFeet(design);
  const lamps: (LampSpot & { rank: number; room: number })[] = [];
  design.rooms.forEach((_, i) => {
    const c = roomCtx(design, clear, i, seed, towers, out);
    const kind = c.room.kind;
    RECIPES[kind](c);
    const top = c.wallTop;
    if (AC_ROOMS[kind] && top > 2.6) place(c, ac(Math.min(2.15, top - 0.55)), { prefer: (s) => (s.cover.some((cv) => cv.exterior) ? 3 : 1) });
    if (kind !== "courtyard") {
      const len = kind === "bath" || c.area < 6 ? 0.6 : 1.2;
      const z = Math.min(2.35, top - 0.3);
      const at = place(c, tube(len, z));
      if (at) {
        const p = add(at.o, left(at.u), 0.35);
        c.lights.push({ at: [p[0], p[1], z - 0.1], intensity: kind === "verandah" ? 2.5 : 3.2, rank: LIGHT_RANK[kind] + Math.min(c.area, 40) / 100 });
      }
    }
    fans(c, out.fans);
    for (const l of c.lights) lamps.push({ ...l, room: i });
  });
  // The few real lights go to the main rooms, one each; every other lamp and tube only glows.
  lamps.sort((a, b) => b.rank - a.rank);
  const used = new Set<number>();
  for (const l of lamps) {
    if (out.lights.length >= MAX_LIGHTS) break;
    if (used.has(l.room)) continue;
    used.add(l.room);
    out.lights.push({ at: l.at, intensity: l.intensity });
  }
  return out;
}
