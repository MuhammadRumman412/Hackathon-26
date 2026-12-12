// Turns a PassiveDesign into merged three.js geometry for PassiveScene.
// Plan (x = east, y = north, h = up) maps to scene (x, h, -y). A wall's outward side is to the right of a→b.
import { BoxGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Feature, PassiveDesign, Pt, Shade, Wall } from "./types";

/** Inside view: walls are drawn solid up to this height, ghosted above it. */
export const CUT = 1.4;
const GHOST = "|ghost";
const FRAME_T = 0.06;
const SLAB_T = 0.12;
const PANEL_TILT = (28 * Math.PI) / 180;

/** A line on the plan to lay boxes along: s runs along u, o runs out along the outward normal. */
export interface Frame {
  p: Pt;
  u: Pt;
}

export interface Batch {
  key: string;
  cat: string;
  ghost: boolean;
  geometry: BufferGeometry;
}

/** A perforated jaali screen, drawn as an alpha-tested plane so it throws dappled shade. */
export interface JaaliPanel {
  frame: Frame;
  s0: number;
  s1: number;
  z0: number;
  z1: number;
}

export function frameOf(a: Pt, b: Pt): Frame & { length: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  return { p: a, u: [dx / length, dy / length], length };
}

/** Frame centred on a point whose outward normal points along a compass bearing (degrees). */
export function facingFrame(at: Pt, bearing: number): Frame {
  const r = (bearing * Math.PI) / 180;
  const f: Pt = [Math.sin(r), Math.cos(r)];
  return { p: at, u: [-f[1], f[0]] };
}

/** Deterministic pseudo-random numbers, so vines and shrubs don't jump between renders. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointInPolygon([x, y]: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** Area centroid; falls back to the vertex mean for degenerate outlines. */
export function centroid(poly: Pt[]): Pt {
  const a = polygonArea(poly);
  if (Math.abs(a) < 1e-6) {
    const n = poly.length || 1;
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const k = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * k;
    cy += (y1 + y2) * k;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

/** Grows a counter-clockwise polygon outward by `d` metres (mitred corners). */
export function offsetPolygon(poly: Pt[], d: number): Pt[] {
  if (!d) return poly;
  const n = poly.length;
  return poly.map((p, i) => {
    const prev = poly[(i - 1 + n) % n];
    const next = poly[(i + 1) % n];
    const n1 = outwardNormal(prev, p);
    const n2 = outwardNormal(p, next);
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    const m = k < 0.2 ? 1 : d / k;
    return [p[0] + (n1[0] + n2[0]) * m, p[1] + (n1[1] + n2[1]) * m];
  });
}

function outwardNormal(a: Pt, b: Pt): Pt {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
}

/** Collects boxes by material category and merges each category into one geometry. */
export class BoxBatch {
  private groups = new Map<string, BufferGeometry[]>();
  readonly jaalis: JaaliPanel[] = [];

  constructor(private readonly inside: boolean) {}

  /** A box along `f`: s0..s1 along the line, o0..o1 outward, z0..z1 up; `tilt` turns it about the line (outer edge down). */
  box(cat: string, f: Frame, s0: number, s1: number, o0: number, o1: number, z0: number, z1: number, tilt = 0) {
    if (s1 - s0 < 1e-3 || o1 - o0 < 1e-3 || z1 - z0 < 1e-3) return;
    const ghostable = this.inside && cat !== "glass";
    if (ghostable && !tilt && z0 < CUT - 1e-3 && z1 > CUT + 1e-3) {
      this.box(cat, f, s0, s1, o0, o1, z0, CUT);
      this.box(cat, f, s0, s1, o0, o1, CUT, z1);
      return;
    }
    const g = new BoxGeometry(s1 - s0, z1 - z0, o1 - o0);
    if (tilt) g.rotateX(tilt);
    g.rotateY(Math.atan2(f.u[1], f.u[0]));
    const sm = (s0 + s1) / 2;
    const om = (o0 + o1) / 2;
    const x = f.p[0] + f.u[0] * sm + f.u[1] * om;
    const y = f.p[1] + f.u[1] * sm - f.u[0] * om;
    g.translate(x, (z0 + z1) / 2, -y);
    const key = ghostable && (z0 + z1) / 2 > CUT ? cat + GHOST : cat;
    const list = this.groups.get(key);
    if (list) list.push(g);
    else this.groups.set(key, [g]);
  }

  merged(): Batch[] {
    const out: Batch[] = [];
    for (const [key, list] of this.groups) {
      const geometry = mergeGeometries(list);
      for (const g of list) g.dispose();
      if (!geometry) continue;
      const ghost = key.endsWith(GHOST);
      out.push({ key, cat: ghost ? key.slice(0, -GHOST.length) : key, ghost, geometry });
    }
    return out;
  }
}

function addWall(batch: BoxBatch, w: Wall, walkable: boolean) {
  const f = frameOf(w.a, w.b);
  const L = f.length;
  const H = w.height;
  const t = w.thickness;
  const half = t / 2;
  // Exterior walls run half a thickness past each end so corners close up.
  const ext = w.exterior ? half : 0;
  const finish = w.exterior ? (w.finish ?? "plaster") : "interior";
  const cat = `${t >= 0.35 ? "mass" : "wall"}:${finish}`;
  const solid = (s0: number, s1: number, z0: number, z1: number) => batch.box(cat, f, s0, s1, -half, half, z0, z1);
  const openings = w.openings
    .map((op) => ({ ...op, o0: Math.max(0, op.at - op.width / 2), o1: Math.min(L, op.at + op.width / 2), sill: Math.max(0, op.sill), head: Math.min(H, op.head) }))
    .filter((op) => op.o1 - op.o0 >= 0.05 && op.head - op.sill >= 0.05);
  // Openings can share a stretch of wall at different heights (a door under a clerestory), so build the wall
  // in columns between opening edges, each one solid around whatever openings cross it.
  const edges = [...new Set([-ext, L + ext, ...openings.flatMap((op) => [op.o0, op.o1])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < edges.length; i++) {
    const [s0, s1] = [edges[i], edges[i + 1]];
    if (s1 - s0 < 1e-4) continue;
    const mid = (s0 + s1) / 2;
    let z = 0;
    for (const op of openings.filter((o) => o.o0 <= mid && mid <= o.o1).sort((p, q) => p.sill - q.sill)) {
      if (op.sill > z) solid(s0, s1, z, op.sill);
      z = Math.max(z, op.head);
    }
    if (z < H) solid(s0, s1, z, H);
  }
  for (const op of openings) {
    if (op.kind === "door" && w.exterior && walkable) foldBack(batch, f, op, openings, -ext, L + ext, half);
    else fillOpening(batch, f, op.kind, op.o0, op.o1, op.sill, op.head, t, w.exterior);
  }
}

/** Doors this wide or wider are drawn as double doors when folded open. */
const DOUBLE_DOOR = 1.2;

/** An opening placed on its wall: `o0`..`o1` along it, `sill`..`head` up. */
interface Placed {
  kind: string;
  o0: number;
  o1: number;
  sill: number;
  head: number;
}

/**
 * An open outside door, folded back flat against the inside face of the wall beside its opening, so it
 * never stands in a walking path. Wide doors are double doors, a leaf folded to each side; a single leaf
 * folds to the side with the most bare wall, never over another doorway or past the wall's end (a folded
 * leaf may cover part of a window next to it from the inside, like a real one does).
 */
function foldBack(
  batch: BoxBatch,
  f: Frame,
  door: Placed,
  openings: Placed[],
  start: number,
  end: number,
  half: number,
) {
  const w = door.o1 - door.o0;
  const leaf = (s0: number, s1: number) => batch.box("door", f, s0, s1, -half - 0.06, -half - 0.01, 0, door.head - 0.02);
  if (w >= DOUBLE_DOOR) {
    leaf(door.o0 - w / 2 + 0.02, door.o0);
    leaf(door.o1, door.o1 + w / 2 - 0.02);
    return;
  }
  const cover = (s0: number, s1: number, o: { o0: number; o1: number }) => Math.max(0, Math.min(s1, o.o1) - Math.max(s0, o.o0));
  const blocked = (s0: number, s1: number) =>
    10 * (Math.max(0, start - s0) + Math.max(0, s1 - end)) +
    openings.reduce((sum, o) => (o.sill < door.head && o !== door ? sum + cover(s0, s1, o) * (o.kind === "door" ? 10 : 1) : sum), 0);
  if (blocked(door.o0 - w, door.o0) <= blocked(door.o1, door.o1 + w)) leaf(door.o0 - w + 0.02, door.o0);
  else leaf(door.o1, door.o1 + w - 0.02);
}

function frameAround(batch: BoxBatch, f: Frame, s0: number, s1: number, z0: number, z1: number, t: number) {
  const d = Math.min(0.12, t * 0.6) / 2;
  batch.box("frame", f, s0, s0 + FRAME_T, -d, d, z0, z1);
  batch.box("frame", f, s1 - FRAME_T, s1, -d, d, z0, z1);
  batch.box("frame", f, s0, s1, -d, d, z1 - FRAME_T, z1);
  batch.box("frame", f, s0, s1, -d, d, z0, z0 + FRAME_T);
}

function fillOpening(
  batch: BoxBatch,
  f: Frame,
  kind: Wall["openings"][number]["kind"],
  s0: number,
  s1: number,
  z0: number,
  z1: number,
  t: number,
  exterior: boolean,
) {
  switch (kind) {
    case "window":
    case "clerestory": {
      frameAround(batch, f, s0, s1, z0, z1, t);
      const w = s1 - s0;
      // Mullions on wide glazing so it reads as windows, not a hole.
      const panes = Math.max(1, Math.round(w / 1.2));
      for (let i = 1; i < panes; i++) {
        const m = s0 + (w * i) / panes;
        batch.box("frame", f, m - FRAME_T / 2, m + FRAME_T / 2, -0.04, 0.04, z0, z1);
      }
      batch.box("glass", f, s0, s1, -0.015, 0.015, z0, z1);
      return;
    }
    case "door":
      // Inside doorways stay open; outside doors are dark timber leaves.
      if (exterior) batch.box("door", f, s0 + 0.02, s1 - 0.02, -0.03, 0.03, z0, z1 - 0.02);
      return;
    case "jaali":
      frameAround(batch, f, s0, s1, z0, z1, t);
      batch.jaalis.push({ frame: f, s0: s0 + FRAME_T, s1: s1 - FRAME_T, z0: z0 + FRAME_T, z1: z1 - FRAME_T });
      return;
    case "vent": {
      frameAround(batch, f, s0, s1, z0, z1, t);
      const slats = Math.max(2, Math.round((z1 - z0) / 0.12));
      const step = (z1 - z0) / slats;
      for (let i = 0; i < slats; i++) {
        const z = z0 + step * (i + 0.5);
        batch.box("frame", f, s0, s1, -t * 0.3, t * 0.3, z - 0.015, z + 0.015, 0.6);
      }
      return;
    }
  }
}

/** The wall a shade hangs on: same line, overlapping it. */
function hostWall(walls: Wall[], s: Shade): Wall | undefined {
  const near = (w: Wall, p: Pt) => {
    const f = frameOf(w.a, w.b);
    const rx = p[0] - w.a[0];
    const ry = p[1] - w.a[1];
    const along = rx * f.u[0] + ry * f.u[1];
    const off = Math.abs(rx * f.u[1] - ry * f.u[0]);
    return off < 0.3 && along > -0.6 && along < f.length + 0.6;
  };
  return walls.find((w) => w.exterior && near(w, s.a) && near(w, s.b)) ?? walls.find((w) => near(w, s.a) && near(w, s.b));
}

function addShade(batch: BoxBatch, design: PassiveDesign, s: Shade, leafy: number, rand: () => number) {
  const f = frameOf(s.a, s.b);
  const L = f.length;
  const wall = hostWall(design.walls, s);
  const o0 = wall ? wall.thickness / 2 : 0;
  const o1 = o0 + s.depth;
  const top = wall?.height ?? s.height + 0.6;
  switch (s.kind) {
    case "overhang":
      batch.box("shade", f, 0, L, o0 - 0.05, o1, s.height, s.height + SLAB_T);
      return;
    case "chajja": {
      const slope = 0.3;
      const run = s.depth / Math.cos(slope);
      const mid = s.height + 0.05 + (Math.sin(slope) * s.depth) / 2;
      batch.box("shade", f, 0, L, o0 + s.depth / 2 - run / 2, o0 + s.depth / 2 + run / 2, mid - 0.04, mid + 0.04, slope);
      const brackets = Math.max(2, Math.round(L / 1.4) + 1);
      for (let i = 0; i < brackets; i++) {
        const at = 0.06 + ((L - 0.12) * i) / (brackets - 1);
        batch.box("shade", f, at - 0.05, at + 0.05, o0, o0 + s.depth * 0.45, s.height - 0.25, s.height + 0.05);
      }
      return;
    }
    case "fin": {
      // Fins stand at the window edges of the wall they guard; on a bare line, every metre.
      const spots = new Set<number>();
      if (wall) {
        const wf = frameOf(wall.a, wall.b);
        const shift = (s.a[0] - wall.a[0]) * wf.u[0] + (s.a[1] - wall.a[1]) * wf.u[1];
        for (const op of wall.openings) {
          for (const edge of [op.at - op.width / 2 - 0.05, op.at + op.width / 2 + 0.05]) {
            const at = edge - shift;
            if (at >= -0.05 && at <= L + 0.05) spots.add(Math.round(Math.min(L, Math.max(0, at)) * 100) / 100);
          }
        }
      }
      if (spots.size === 0) {
        const n = Math.max(1, Math.round(L));
        for (let i = 0; i <= n; i++) spots.add((L * i) / n);
      }
      // `height` is the fin's foot; a fin with its foot up high hangs from the wall top instead.
      const z0 = top - s.height >= 1 ? s.height : 0.2;
      const z1 = top - s.height >= 1 ? top : Math.max(s.height, 2.2);
      for (const at of spots) batch.box("shade", f, at - 0.05, at + 0.05, o0, o1, z0, z1);
      return;
    }
    case "louvres": {
      const slats = Math.max(2, Math.round(s.depth / 0.22));
      const step = s.depth / slats;
      for (let i = 0; i < slats; i++) {
        const o = o0 + step * (i + 0.5);
        batch.box("shade", f, 0, L, o - 0.09, o + 0.09, s.height + 0.08, s.height + 0.11, 0.8);
      }
      batch.box("frame", f, 0, 0.06, o0, o1, s.height, s.height + 0.18);
      batch.box("frame", f, L - 0.06, L, o0, o1, s.height, s.height + 0.18);
      batch.box("frame", f, 0, L, o1 - 0.05, o1, s.height, s.height + 0.18);
      return;
    }
    case "pergola": {
      const beams = Math.max(2, Math.round(L / 0.6) + 1);
      for (let i = 0; i < beams; i++) {
        const at = 0.05 + ((L - 0.1) * i) / (beams - 1);
        batch.box("wood", f, at - 0.05, at + 0.05, o0, o1, s.height, s.height + 0.16);
      }
      batch.box("wood", f, 0, L, o1 - 0.14, o1, s.height - 0.2, s.height);
      const posts = Math.max(2, Math.round(L / 3) + 1);
      for (let i = 0; i < posts; i++) {
        const at = 0.1 + ((L - 0.2) * i) / (posts - 1);
        batch.box("wood", f, at - 0.08, at + 0.08, o1 - 0.15, o1 - 0.0, 0, s.height - 0.2);
      }
      addLeaves(batch, f, 0, L, o0, o1, s.height + 0.16, leafy, rand);
      return;
    }
  }
}

/** A loose mat of leaf clumps over a pergola or trellis; `leafy` 0..1 is how much is in leaf. */
function addLeaves(batch: BoxBatch, f: Frame, s0: number, s1: number, o0: number, o1: number, z: number, leafy: number, rand: () => number) {
  const cell = 0.45;
  for (let s = s0; s < s1 - 0.1; s += cell) {
    for (let o = o0; o < o1 - 0.1; o += cell) {
      if (rand() > leafy) continue;
      const w = cell * (0.7 + rand() * 0.6);
      const h = 0.12 + rand() * 0.18;
      const sc = s + cell / 2 + (rand() - 0.5) * 0.15;
      const oc = o + cell / 2 + (rand() - 0.5) * 0.15;
      batch.box("vine", f, sc - w / 2, Math.min(s1, sc + w / 2), oc - w / 2, Math.min(o1, oc + w / 2), z, z + h);
    }
  }
}

/** Underside of the lowest roof over a point (where a shaft opens into the room), or 0 outdoors. */
function ceilingAt(at: Pt, design: PassiveDesign): number {
  const over = design.roofs.filter((r) => pointInPolygon(at, r.poly)).map((r) => r.height - SLAB_T * 2.5);
  return over.length ? Math.min(...over) : 0;
}

function addTower(batch: BoxBatch, ft: Feature, design: PassiveDesign, walkable: boolean) {
  const [w, d] = ft.size ?? [1.4, 1.4];
  const top = ft.height ?? maxRoofHeight(design) + 2.4;
  const f = facingFrame(ft.at, ft.facing ?? 0);
  const hw = w / 2;
  const hd = d / 2;
  const T = 0.12;
  // Walking through the house, a shaft inside it opens at the ceiling instead of standing in the room.
  const foot = walkable ? ceilingAt(ft.at, design) : 0;
  if (foot > 0) batch.box("frame", f, -hw, hw, -hd, hd, foot - 0.03, foot);
  if (ft.kind === "windcatcher") {
    const mouth = Math.min(1.6, top * 0.3);
    const base = top - 0.25 - mouth;
    batch.box("tower", f, -hw, hw, -hd, hd, foot, base);
    batch.box("tower", f, -hw, hw, -hd, -hd + T, base, top - 0.25);
    batch.box("tower", f, -hw, -hw + T, -hd, hd, base, top - 0.25);
    batch.box("tower", f, hw - T, hw, -hd, hd, base, top - 0.25);
    // Dark throat so the open mouth reads from a distance.
    batch.box("frame", f, -hw + T, hw - T, -hd + T, -hd + T + 0.03, base, top - 0.25);
    batch.box("frame", f, -hw + T, hw - T, -hd + T, hd, base, base + 0.03);
    batch.box("tower", f, -hw - 0.15, hw + 0.15, -hd - 0.15, hd + 0.15, top - 0.25, top);
    return;
  }
  // Solar chimney: dark shaft, glazed on its sun face, cap raised on posts so hot air leaves.
  const capGap = 0.55;
  batch.box("chimney", f, -hw, hw, -hd, hd, foot, top - capGap - 0.2);
  batch.box("glass", f, -hw + 0.1, hw - 0.1, hd, hd + 0.03, Math.max(0.5, top * 0.35), top - capGap - 0.35);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cs = sx * (hw - 0.06);
    const co = sy * (hd - 0.06);
    batch.box("chimney", f, cs - 0.06, cs + 0.06, co - 0.06, co + 0.06, top - capGap - 0.2, top - 0.2);
  }
  batch.box("chimney", f, -hw - 0.2, hw + 0.2, -hd - 0.2, hd + 0.2, top - 0.2, top);
}

function addTrellis(batch: BoxBatch, ft: Feature, leafy: number, rand: () => number) {
  const w = ft.size?.[0] ?? 3;
  const h = ft.height ?? 2.4;
  const f = facingFrame(ft.at, ft.facing ?? 180);
  const posts = Math.max(2, Math.round(w / 1.2) + 1);
  for (let i = 0; i < posts; i++) {
    const at = -w / 2 + (w * i) / (posts - 1);
    batch.box("wood", f, at - 0.04, at + 0.04, -0.04, 0.04, 0, h);
  }
  for (let z = 0.6; z < h; z += 0.6) batch.box("wood", f, -w / 2, w / 2, -0.02, 0.02, z - 0.02, z + 0.02);
  // Leaves climb the screen face.
  const cell = 0.4;
  for (let s = -w / 2; s < w / 2 - 0.1; s += cell) {
    for (let z = 0.2; z < h - 0.1; z += cell) {
      if (rand() > leafy * (1 - (z / h) * 0.3)) continue;
      const size = cell * (0.7 + rand() * 0.6);
      batch.box("vine", f, s, s + size, 0.03, 0.03 + 0.12 + rand() * 0.1, z, z + size);
    }
  }
}

function addPanels(batch: BoxBatch, ft: Feature, design: PassiveDesign) {
  const [w, d] = ft.size ?? [4, 3];
  const z = ft.height ?? maxRoofHeight(design);
  const f = facingFrame(ft.at, ft.facing ?? 180);
  const pl = 1.7;
  const rowDepth = pl * Math.cos(PANEL_TILT);
  const rows = Math.max(1, Math.floor((d + 0.6) / (rowDepth + 0.6)));
  const cols = Math.max(1, Math.floor(w / 1.05));
  const rise = (Math.sin(PANEL_TILT) * pl) / 2;
  for (let r = 0; r < rows; r++) {
    const oc = d / 2 - rowDepth / 2 - r * (rowDepth + 0.6);
    for (let c = 0; c < cols; c++) {
      const sc = -w / 2 + 1.05 * (c + 0.5);
      batch.box("panel", f, sc - 0.5, sc + 0.5, oc - pl / 2, oc + pl / 2, z + 0.25 + rise - 0.02, z + 0.25 + rise + 0.02, PANEL_TILT);
    }
    batch.box("rack", f, -w / 2, -w / 2 + cols * 1.05, oc - rowDepth / 2, oc - rowDepth / 2 + 0.06, z, z + 0.25 + 0.05);
    batch.box("rack", f, -w / 2, -w / 2 + cols * 1.05, oc + rowDepth / 2 - 0.06, oc + rowDepth / 2, z, z + 0.25 + rise * 2);
  }
}

export function maxRoofHeight(design: PassiveDesign): number {
  let h = 0;
  for (const r of design.roofs) h = Math.max(h, r.height);
  for (const w of design.walls) h = Math.max(h, w.height);
  return h || 3.2;
}

/**
 * Walls, openings, shades and the box-built features, merged by material. `walkable` is for the walkthrough:
 * outside doors folded open, and shafts inside the house opening at the ceiling.
 */
export function buildBoxes(design: PassiveDesign, inside: boolean, leafy: number, walkable = false) {
  const batch = new BoxBatch(inside);
  const rand = seeded(design.walls.length * 7919 + design.rooms.length * 104729);
  for (const w of design.walls) addWall(batch, w, walkable);
  for (const s of design.shades) addShade(batch, design, s, leafy, rand);
  for (const ft of design.features) {
    if (ft.kind === "windcatcher" || ft.kind === "solar-chimney") addTower(batch, ft, design, walkable);
    else if (ft.kind === "trellis-vines") addTrellis(batch, ft, leafy, rand);
    // Panels would only clutter the plan with the roof off.
    else if (ft.kind === "solar-panels" && !inside) addPanels(batch, ft, design);
  }
  return { batches: batch.merged(), jaalis: batch.jaalis };
}

/** Plan centre of the house, and how far the house itself and everything around it (garden too) reach from it. */
export function planBounds(design: PassiveDesign): { center: Pt; house: number; all: number } {
  const pts: Pt[] = [];
  for (const w of design.walls) pts.push(w.a, w.b);
  for (const r of design.roofs) pts.push(...offsetPolygon(r.poly, r.eave ?? 0));
  for (const s of design.shades) pts.push(s.a, s.b);
  for (const room of design.rooms) pts.push(...room.poly);
  const core = boundsOf(pts);
  const center: Pt = [(core[0] + core[2]) / 2, (core[1] + core[3]) / 2];
  const reach = (p: Pt, extra = 0) => Math.hypot(p[0] - center[0], p[1] - center[1]) + extra;
  let house = 1;
  for (const p of pts) house = Math.max(house, reach(p));
  let all = house;
  for (const ft of design.features) {
    const r = ft.kind === "tree" ? (ft.size?.[0] ?? 4.5) / 2 : ft.size ? Math.hypot(...ft.size) / 2 : 0.5;
    all = Math.max(all, reach(ft.at, r));
  }
  return { center, house, all };
}

function boundsOf(pts: Pt[]): [number, number, number, number] {
  if (pts.length === 0) return [-5, -5, 5, 5];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}
