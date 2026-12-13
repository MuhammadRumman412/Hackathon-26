import { memo, useMemo } from "react";
import { DEPTH, HEIGHT, PARAPET_H, ROOF_KEEP_OUT, WIDTH } from "./HouseModel";
import { MergeStatic } from "./MergeStatic";
import { COLORS } from "./palette";

// Rooftop solar drawn in the WORLD frame (+Z is south, +X east): the panels face true south at a 20° tilt
// whatever way the house itself faces, as in the solar simulation.
const AREA_PER_KWP = 5.5; // m² of panel per kW
const MODULE_W = 1.1; // along the row, east-west
const MODULE_L = 2.0; // up the slope
const TILT = (20 * Math.PI) / 180;
const ROW_DEPTH = MODULE_L * Math.cos(TILT); // footprint of one row, north-south
const ROW_GAP = 1.0; // so a row doesn't shade the one behind it
const INSET = 0.6; // clear of the parapet
const BASE_Y = HEIGHT + PARAPET_H + 0.05; // lower edge, just above the parapet top
const DEG = Math.PI / 180;

type Pt = [number, number]; // world x, z

/** The roof inset from its edges, in world x/z, for a house rotated by `rotation` about the vertical. */
function roofOutline(rotation: number): Pt[] {
  const hx = WIDTH / 2 - INSET;
  const hz = DEPTH / 2 - INSET;
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  return (
    [
      [-hx, -hz],
      [hx, -hz],
      [hx, hz],
      [-hx, hz],
    ] as Pt[]
  ).map(([x, z]) => [x * c + z * s, -x * s + z * c]);
}

/** Where the line z = const crosses a convex outline, or null if it misses. */
function span(outline: Pt[], z: number): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length];
    if ((z0 - z) * (z1 - z) > 0 || z0 === z1) return;
    const x = x0 + ((z - z0) / (z1 - z0)) * (x1 - x0);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  });
  return lo <= hi ? [lo, hi] : null;
}

/** Module centres (world x, z of the row's middle) filling rows from the north edge until `count` are placed. */
function layout(rotation: number, count: number): Pt[] {
  const outline = roofOutline(rotation);
  const zs = outline.map(([, z]) => z);
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  // The stair room, grown by about one module so no panel overlaps it at any house rotation.
  const k = ROOF_KEEP_OUT;
  const clearOfStairs = ([x, z]: Pt) => {
    const lx = x * c - z * s;
    const lz = x * s + z * c;
    return lx < k.x0 - 1 || lx > k.x1 + 1 || lz < k.z0 - 1 || lz > k.z1 + 1;
  };
  const out: Pt[] = [];
  for (let z0 = Math.min(...zs); z0 + ROW_DEPTH <= Math.max(...zs) && out.length < count; z0 += ROW_DEPTH + ROW_GAP) {
    // A convex outline holds the whole row's depth where it holds both of its edges.
    const a = span(outline, z0);
    const b = span(outline, z0 + ROW_DEPTH);
    if (!a || !b) continue;
    const lo = Math.max(a[0], b[0]);
    const hi = Math.min(a[1], b[1]);
    const slots = Math.floor((hi - lo) / MODULE_W);
    const start = (lo + hi) / 2 - (slots * MODULE_W) / 2 + MODULE_W / 2;
    const free = Array.from({ length: slots }, (_, i): Pt => [start + i * MODULE_W, z0 + ROW_DEPTH / 2]).filter(clearOfStairs);
    // A part-filled row sits in the middle of the free slots.
    const need = Math.min(count - out.length, free.length);
    const skip = Math.floor((free.length - need) / 2);
    out.push(...free.slice(skip, skip + need));
  }
  return out;
}

export const SolarPanels = memo(function SolarPanels({ kwp, frontBearing }: { kwp: number; frontBearing: number }) {
  // Same rotation as HouseModel: the front (+Z) turned to the compass bearing.
  const modules = useMemo(
    () => layout(Math.PI - frontBearing * DEG, Math.round((kwp * AREA_PER_KWP) / (MODULE_W * MODULE_L))),
    [kwp, frontBearing],
  );
  const lift = (MODULE_L / 2) * Math.sin(TILT);
  return (
    <MergeStatic>
      {modules.map(([x, z]) => (
        // Positive rotation about X lowers the south (+Z) edge, so the panel faces south.
        <group key={`${x.toFixed(2)},${z.toFixed(2)}`} position={[x, BASE_Y + lift, z]} rotation={[TILT, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[MODULE_W - 0.06, 0.04, MODULE_L - 0.06]} />
            <meshStandardMaterial color={COLORS.panel} roughness={0.35} metalness={0.3} />
          </mesh>
          <mesh position={[0, -0.03, 0]}>
            <boxGeometry args={[MODULE_W, 0.02, MODULE_L]} />
            <meshStandardMaterial color={COLORS.panelFrame} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </MergeStatic>
  );
});
