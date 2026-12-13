import { memo } from "react";
import { MergeStatic } from "./MergeStatic";
import { COLORS } from "./palette";

// The backend's reference house, in metres (1 unit = 1 m), dressed as a Pakistani single-storey house:
// raised plinth, separate framed windows with sills, a wooden front door up three steps, a cornice at
// the roof line, a parapet, and the stair room (mumty) with its water tank on the roof.
// Built with the front facade facing +Z (south); the parent rotates it.
export const WIDTH = 12; // front facade length, along X
export const DEPTH = 10; // along Z
export const HEIGHT = 3; // top of roof slab
const WALL_T = 0.25;
const SLAB_T = 0.15;
export const PARAPET_H = 0.75;
const PARAPET_T = 0.18;
const INSULATION_T = 0.12; // exaggerated so it reads at a glance
const WALL_TOP = HEIGHT - SLAB_T;
const PLINTH_H = 0.45;
const HEAD = 2.5; // top of every window and the door
const DOOR_W = 1.1;
const CHAJJA_T = 0.08;

/** Roof area the stair room takes, in the house's own frame; rooftop solar keeps clear of it. */
export const ROOF_KEEP_OUT = { x0: -WIDTH / 2 + 0.35, x1: -WIDTH / 2 + 3.35, z0: -DEPTH / 2 + 0.35, z1: -DEPTH / 2 + 3.15 };
const MUMTY_H = 2.4;

type Vec3 = [number, number, number];

function Block({
  size,
  position,
  color,
  shadows = true,
  rough = 0.92,
}: {
  size: Vec3;
  position: Vec3;
  color: string;
  shadows?: boolean;
  rough?: number;
}) {
  return (
    <mesh position={position} castShadow={shadows} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  );
}

interface Opening {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A wall from -length/2 to length/2 with rectangular holes, its depth centred on `z`. */
function WallWithOpenings(props: { length: number; openings: Opening[]; top: number; depth: number; z: number; color: string }) {
  const { length, top, depth, z, color } = props;
  const blocks: { x0: number; x1: number; y0: number; y1: number }[] = [];
  let cursor = -length / 2;
  for (const o of [...props.openings].sort((a, b) => a.x0 - b.x0)) {
    if (o.x0 > cursor) blocks.push({ x0: cursor, x1: o.x0, y0: 0, y1: top });
    if (o.y0 > 0) blocks.push({ x0: o.x0, x1: o.x1, y0: 0, y1: o.y0 });
    blocks.push({ x0: o.x0, x1: o.x1, y0: o.y1, y1: top });
    cursor = o.x1;
  }
  if (cursor < length / 2) blocks.push({ x0: cursor, x1: length / 2, y0: 0, y1: top });
  return (
    <>
      {blocks.map((b, i) => (
        <Block
          key={i}
          size={[b.x1 - b.x0, b.y1 - b.y0, depth]}
          position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, z]}
          color={color}
        />
      ))}
    </>
  );
}

/**
 * Windows for one facade with the same glass area as the simulation (wwr x facade x storey height),
 * as separate windows of a normal height instead of one long strip.
 */
function facadeLayout(facadeLength: number, wallLength: number, wwr: number, door: boolean) {
  const height = wwr >= 0.35 ? 2.0 : 1.5;
  const total = (wwr * facadeLength * HEIGHT) / height;
  const n = Math.max(1, Math.round(total / 1.6));
  const doorZone = door ? DOOR_W + 0.9 : 0;
  const start = -wallLength / 2 + 0.4;
  const span = wallLength - 0.8 - doorZone;
  const gap = Math.max(0.25, (span - total) / (n + 1));
  const width = (span - gap * (n + 1)) / n;
  const windows: Opening[] = Array.from({ length: n }, (_, i) => {
    const x0 = start + gap + i * (width + gap);
    return { x0, x1: x0 + width, y0: HEAD - height, y1: HEAD };
  });
  const doorX = door ? wallLength / 2 - 0.4 - doorZone / 2 : null;
  return { windows, doorX };
}

interface FacadeProps {
  facadeLength: number;
  wallLength: number;
  insulationLength: number;
  wwr: number;
  overhangDepth: number | null;
  insulated: boolean;
  door?: boolean;
}

function Facade({ facadeLength, wallLength, insulationLength, wwr, overhangDepth, insulated, door = false }: FacadeProps) {
  const { windows, doorX } = facadeLayout(facadeLength, wallLength, wwr, door);
  const outer = insulated ? INSULATION_T : 0;
  const doorOpening: Opening[] =
    doorX === null ? [] : [{ x0: doorX - DOOR_W / 2, x1: doorX + DOOR_W / 2, y0: PLINTH_H, y1: HEAD }];
  const openings = [...windows, ...doorOpening];

  return (
    <group>
      <WallWithOpenings length={wallLength} openings={openings} top={WALL_TOP} depth={WALL_T} z={-WALL_T / 2} color={COLORS.wall} />
      {insulated && (
        <>
          {/* Insulation sits under the outer plaster, so the wall stays wall-coloured; the yellow layer shows
              where the wall is cut: round every window and door. */}
          <WallWithOpenings
            length={insulationLength}
            openings={openings}
            top={HEIGHT}
            depth={INSULATION_T}
            z={INSULATION_T / 2}
            color={COLORS.wall}
          />
          {openings.map((o, i) => (
            <group key={i}>
              <Block size={[0.05, o.y1 - o.y0, INSULATION_T]} position={[o.x0 + 0.025, (o.y0 + o.y1) / 2, INSULATION_T / 2]} color={COLORS.insulation} />
              <Block size={[0.05, o.y1 - o.y0, INSULATION_T]} position={[o.x1 - 0.025, (o.y0 + o.y1) / 2, INSULATION_T / 2]} color={COLORS.insulation} />
              <Block size={[o.x1 - o.x0, 0.05, INSULATION_T]} position={[(o.x0 + o.x1) / 2, o.y1 - 0.025, INSULATION_T / 2]} color={COLORS.insulation} />
            </group>
          ))}
        </>
      )}

      {windows.map((w, i) => {
        const cx = (w.x0 + w.x1) / 2;
        const width = w.x1 - w.x0;
        const h = w.y1 - w.y0;
        const cy = (w.y0 + w.y1) / 2;
        return (
          <group key={i}>
            {/* Glass set back in the wall, then a dark frame with a middle mullion and transom. */}
            <mesh position={[cx, cy, -0.12]} receiveShadow>
              <boxGeometry args={[width, h, 0.04]} />
              <meshStandardMaterial color={COLORS.glass} transparent opacity={0.6} roughness={0.12} metalness={0.15} depthWrite={false} />
            </mesh>
            <Block size={[width, 0.07, 0.1]} position={[cx, w.y1 - 0.035, -0.08]} color={COLORS.dark} />
            <Block size={[width, 0.07, 0.1]} position={[cx, w.y0 + 0.035, -0.08]} color={COLORS.dark} />
            <Block size={[0.07, h, 0.1]} position={[w.x0 + 0.035, cy, -0.08]} color={COLORS.dark} />
            <Block size={[0.07, h, 0.1]} position={[w.x1 - 0.035, cy, -0.08]} color={COLORS.dark} />
            <Block size={[0.05, h, 0.08]} position={[cx, cy, -0.09]} color={COLORS.dark} />
            <Block size={[width, 0.05, 0.08]} position={[cx, w.y0 + h * 0.7, -0.09]} color={COLORS.dark} />
            {/* Sill ledge. */}
            <Block size={[width + 0.2, 0.06, 0.16]} position={[cx, w.y0 - 0.03, outer + 0.05]} color={COLORS.trim} />
            {/* Sunshade (chajja) over each window, as deep as the simulated overhang. */}
            {overhangDepth !== null && (
              <Block
                size={[width + 0.4, CHAJJA_T, overhangDepth]}
                position={[cx, HEAD + 0.08 + CHAJJA_T / 2, outer + overhangDepth / 2]}
                color={COLORS.trim}
              />
            )}
          </group>
        );
      })}

      {doorX !== null && (
        <>
          {/* Wooden door in a frame, a small canopy, and three steps up the plinth. */}
          <Block size={[DOOR_W - 0.12, HEAD - PLINTH_H - 0.06, 0.06]} position={[doorX, (HEAD + PLINTH_H) / 2 - 0.03, -0.1]} color={COLORS.door} rough={0.7} />
          <Block size={[0.08, HEAD - PLINTH_H, 0.12]} position={[doorX - DOOR_W / 2 + 0.04, (HEAD + PLINTH_H) / 2, -0.06]} color={COLORS.dark} />
          <Block size={[0.08, HEAD - PLINTH_H, 0.12]} position={[doorX + DOOR_W / 2 - 0.04, (HEAD + PLINTH_H) / 2, -0.06]} color={COLORS.dark} />
          <Block size={[DOOR_W, 0.08, 0.12]} position={[doorX, HEAD - 0.04, -0.06]} color={COLORS.dark} />
          <Block size={[DOOR_W + 0.6, CHAJJA_T, 0.7]} position={[doorX, HEAD + 0.08 + CHAJJA_T / 2, outer + 0.35]} color={COLORS.trim} />
          {[0, 1, 2].map((i) => (
            <Block
              key={i}
              size={[DOOR_W + 0.5, PLINTH_H - i * 0.15, 0.3]}
              position={[doorX, (PLINTH_H - i * 0.15) / 2, outer + 0.08 + 0.15 + i * 0.3]}
              color={COLORS.plinth}
            />
          ))}
          {/* Paving path from the steps, so the front reads clearly. */}
          <Block size={[DOOR_W + 0.4, 0.03, 2.4]} position={[doorX, 0.015, outer + 1.0 + 1.2]} color={COLORS.path} shadows={false} />
        </>
      )}
    </group>
  );
}

/** Stair room on the roof (mumty) with its door, a small window and the water tank on top. */
function Mumty() {
  const { x0, x1, z0, z1 } = ROOF_KEEP_OUT;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const top = HEIGHT + MUMTY_H;
  return (
    <group>
      <Block size={[w, MUMTY_H, d]} position={[cx, HEIGHT + MUMTY_H / 2, cz]} color={COLORS.wall} />
      <Block size={[w + 0.24, SLAB_T, d + 0.24]} position={[cx, top + SLAB_T / 2, cz]} color={COLORS.trim} />
      {/* Door onto the roof, facing the open roof (+X), and a small window to the back. */}
      <Block size={[0.06, 2.0, 0.9]} position={[x1 + 0.03, HEIGHT + 1.0, cz + 0.4]} color={COLORS.door} rough={0.7} />
      <Block size={[0.6, 0.5, 0.06]} position={[cx, HEIGHT + 1.7, z0 - 0.03]} color={COLORS.glass} />
      {/* Water tank on a low stand. */}
      <Block size={[1.2, 0.25, 1.2]} position={[cx + 0.4, top + SLAB_T + 0.125, cz]} color={COLORS.dark} />
      <mesh position={[cx + 0.4, top + SLAB_T + 0.25 + 0.55, cz]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.55, 1.1, 24]} />
        <meshStandardMaterial color={COLORS.tank} roughness={0.6} />
      </mesh>
      <mesh position={[cx + 0.4, top + SLAB_T + 0.25 + 1.15, cz]} castShadow>
        <cylinderGeometry args={[0.25, 0.4, 0.12, 20]} />
        <meshStandardMaterial color={COLORS.tank} roughness={0.6} />
      </mesh>
    </group>
  );
}

export interface HouseModelProps {
  /** Compass bearing (radians clockwise from north) the front facade faces. */
  frontAzimuth: number;
  wwr: number;
  overhangDepth: number | null;
  wallInsulated: boolean;
  roofInsulated: boolean;
}

export const HouseModel = memo(function HouseModel({ frontAzimuth, wwr, overhangDepth, wallInsulated, roofInsulated }: HouseModelProps) {
  const ins = wallInsulated ? INSULATION_T : 0;
  const outerX = WIDTH / 2 + ins;
  const outerZ = DEPTH / 2 + ins;
  const shared = { wwr, overhangDepth, insulated: wallInsulated };
  const long = { facadeLength: WIDTH, wallLength: WIDTH, insulationLength: WIDTH + 2 * ins };
  const short = { facadeLength: DEPTH, wallLength: DEPTH - 2 * WALL_T, insulationLength: DEPTH };
  // Rings around the outside: the plinth at the foot, the cornice at the roof line, the parapet above.
  const ring = (y: number, h: number, out: number, color: string, t = 0.12) => (
    <>
      <Block size={[2 * (outerX + out), h, t]} position={[0, y, outerZ + out - t / 2]} color={color} />
      <Block size={[2 * (outerX + out), h, t]} position={[0, y, -outerZ - out + t / 2]} color={color} />
      <Block size={[t, h, 2 * (outerZ + out) - 2 * t]} position={[outerX + out - t / 2, y, 0]} color={color} />
      <Block size={[t, h, 2 * (outerZ + out) - 2 * t]} position={[-outerX - out + t / 2, y, 0]} color={color} />
    </>
  );

  return (
    // Local +Z (front) is rotated to point at the requested compass bearing. ~200 boxes, drawn merged.
    <MergeStatic>
      <group rotation={[0, Math.PI - frontAzimuth, 0]}>
        <group position={[0, 0, DEPTH / 2]}>
          <Facade {...long} {...shared} door />
        </group>
        <group position={[0, 0, -DEPTH / 2]} rotation={[0, Math.PI, 0]}>
          <Facade {...long} {...shared} />
        </group>
        <group position={[WIDTH / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <Facade {...short} {...shared} />
        </group>
        <group position={[-WIDTH / 2, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <Facade {...short} {...shared} />
        </group>

        {ring(PLINTH_H / 2, PLINTH_H, 0.08, COLORS.plinth, 0.14)}
        {ring(HEIGHT - SLAB_T / 2, SLAB_T + 0.06, 0.12, COLORS.trim, 0.2)}

        <Block size={[WIDTH - 0.1, 0.04, DEPTH - 0.1]} position={[0, PLINTH_H, 0]} color={COLORS.floor} shadows={false} />
        <Block size={[WIDTH, SLAB_T, DEPTH]} position={[0, HEIGHT - SLAB_T / 2, 0]} color={COLORS.roof} />
        {roofInsulated && (
          <>
            {/* Insulation board under light roof tiles; its yellow edge shows just inside the parapet. */}
            <Block
              size={[2 * outerX - 2 * PARAPET_T, INSULATION_T, 2 * outerZ - 2 * PARAPET_T]}
              position={[0, HEIGHT + INSULATION_T / 2, 0]}
              color={COLORS.insulation}
            />
            <Block
              size={[2 * outerX - 2 * PARAPET_T - 0.5, 0.03, 2 * outerZ - 2 * PARAPET_T - 0.5]}
              position={[0, HEIGHT + INSULATION_T + 0.015, 0]}
              color={COLORS.roofTile}
            />
          </>
        )}
        {/* Parapet in the wall colour with a lighter coping on top. */}
        {ring(HEIGHT + PARAPET_H / 2, PARAPET_H, 0, COLORS.wall, PARAPET_T)}
        {ring(HEIGHT + PARAPET_H + 0.03, 0.06, 0.03, COLORS.trim, PARAPET_T + 0.06)}
        <Mumty />
      </group>
    </MergeStatic>
  );
});
