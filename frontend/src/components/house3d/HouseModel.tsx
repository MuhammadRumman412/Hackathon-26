import { memo, type ReactNode } from "react";
import { COLORS } from "./palette";

// The backend's reference house, in metres (1 unit = 1 m).
// Built with the front facade facing +Z (south); the parent rotates it.
export const WIDTH = 12; // front facade length, along X
export const DEPTH = 10; // along Z
export const HEIGHT = 3; // top of roof slab
const WALL_T = 0.25;
const SLAB_T = 0.15;
export const PARAPET_H = 0.3;
const PARAPET_T = 0.15;
const INSULATION_T = 0.12; // exaggerated so it reads at a glance
const BAND_TOP = 2.4;
const BAND_SHARE = 0.8; // window band runs along 80% of each facade
const OVERHANG_Y = 2.45;
const OVERHANG_T = 0.08;
const DOOR_W = 0.9;
const DOOR_H = 2.1;
const WALL_TOP = HEIGHT - SLAB_T;

type Vec3 = [number, number, number];

function Block({
  size,
  position,
  color,
  shadows = true,
}: {
  size: Vec3;
  position: Vec3;
  color: string;
  shadows?: boolean;
}) {
  return (
    <mesh position={position} castShadow={shadows} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.92} />
    </mesh>
  );
}

/** A wall with a centred window band, its outer face at local z = 0, pointing to +Z. */
function WallWithBand({
  length,
  band,
  sill,
  top,
  depth,
  z,
  color,
}: {
  length: number;
  band: number;
  sill: number;
  top: number;
  depth: number;
  z: number;
  color: string;
}) {
  const pier = (length - band) / 2;
  const pierX = band / 2 + pier / 2;
  const bandH = BAND_TOP - sill;
  return (
    <>
      <Block size={[length, sill, depth]} position={[0, sill / 2, z]} color={color} />
      <Block size={[length, top - BAND_TOP, depth]} position={[0, (BAND_TOP + top) / 2, z]} color={color} />
      <Block size={[pier, bandH, depth]} position={[-pierX, sill + bandH / 2, z]} color={color} />
      <Block size={[pier, bandH, depth]} position={[pierX, sill + bandH / 2, z]} color={color} />
    </>
  );
}

interface FacadeProps {
  facadeLength: number;
  wallLength: number;
  insulationLength: number;
  bandHeight: number;
  overhangDepth: number | null;
  insulated: boolean;
  door?: boolean;
}

function Facade({
  facadeLength,
  wallLength,
  insulationLength,
  bandHeight,
  overhangDepth,
  insulated,
  door = false,
}: FacadeProps) {
  const band = facadeLength * BAND_SHARE;
  const sill = BAND_TOP - bandHeight;
  const outer = insulated ? INSULATION_T : 0;
  const mullions = Math.max(2, Math.round(band / 1.2));
  const doorX = band / 2 + (facadeLength - band) / 4;

  return (
    <group>
      <WallWithBand
        length={wallLength}
        band={band}
        sill={sill}
        top={WALL_TOP}
        depth={WALL_T}
        z={-WALL_T / 2}
        color={COLORS.wall}
      />
      {insulated && (
        <WallWithBand
          length={insulationLength}
          band={band}
          sill={sill}
          top={HEIGHT}
          depth={INSULATION_T}
          z={INSULATION_T / 2}
          color={COLORS.insulation}
        />
      )}

      {/* Glass, set just behind the outer face of the structural wall. */}
      <mesh position={[0, sill + bandHeight / 2, -0.07]} receiveShadow>
        <boxGeometry args={[band, bandHeight, 0.04]} />
        <meshStandardMaterial
          color={COLORS.glass}
          transparent
          opacity={0.55}
          roughness={0.15}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      {Array.from({ length: mullions + 1 }, (_, i) => (
        <Block
          key={i}
          size={[0.06, bandHeight, 0.08]}
          position={[-band / 2 + (band * i) / mullions, sill + bandHeight / 2, -0.06]}
          color={COLORS.dark}
        />
      ))}

      {overhangDepth !== null && (
        <Block
          size={[band, OVERHANG_T, overhangDepth]}
          position={[0, OVERHANG_Y + OVERHANG_T / 2, outer + overhangDepth / 2]}
          color={COLORS.dark}
        />
      )}

      {door && (
        <>
          <Block size={[DOOR_W, DOOR_H, 0.06]} position={[doorX, DOOR_H / 2, outer + 0.03]} color={COLORS.dark} />
          {/* Paving path from the front door, so the front reads clearly. */}
          <Block
            size={[DOOR_W + 0.3, 0.03, 2.6]}
            position={[doorX, 0.015, outer + 1.3]}
            color={COLORS.path}
            shadows={false}
          />
        </>
      )}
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
  /** Leave off the roof and parapet so the rooms inside show. */
  cutaway?: boolean;
  /** Drawn in the house's own frame (front = +Z), e.g. the room plan. */
  children?: ReactNode;
}

export const HouseModel = memo(function HouseModel({
  frontAzimuth,
  wwr,
  overhangDepth,
  wallInsulated,
  roofInsulated,
  cutaway = false,
  children,
}: HouseModelProps) {
  // The backend spreads the glazing as a continuous band over 80% of the facade length.
  const bandHeight = Math.min(BAND_TOP - 0.1, (wwr * HEIGHT) / BAND_SHARE);
  const ins = wallInsulated ? INSULATION_T : 0;
  const outerX = WIDTH / 2 + ins;
  const outerZ = DEPTH / 2 + ins;
  const shared = { bandHeight, overhangDepth, insulated: wallInsulated };
  const long = { facadeLength: WIDTH, wallLength: WIDTH, insulationLength: WIDTH + 2 * ins };
  const short = { facadeLength: DEPTH, wallLength: DEPTH - 2 * WALL_T, insulationLength: DEPTH };

  return (
    // Local +Z (front) is rotated to point at the requested compass bearing.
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

      {/* Floor, then roof slab, roof insulation and parapet unless cut away. */}
      <Block size={[WIDTH - 0.1, 0.04, DEPTH - 0.1]} position={[0, 0.02, 0]} color={COLORS.floor} shadows={false} />
      {!cutaway && (
        <>
          <Block size={[WIDTH, SLAB_T, DEPTH]} position={[0, HEIGHT - SLAB_T / 2, 0]} color={COLORS.roof} />
          {roofInsulated && (
            <Block
              size={[2 * outerX - 2 * PARAPET_T, INSULATION_T, 2 * outerZ - 2 * PARAPET_T]}
              position={[0, HEIGHT + INSULATION_T / 2, 0]}
              color={COLORS.insulation}
            />
          )}
          <Block
            size={[2 * outerX, PARAPET_H, PARAPET_T]}
            position={[0, HEIGHT + PARAPET_H / 2, outerZ - PARAPET_T / 2]}
            color={COLORS.dark}
          />
          <Block
            size={[2 * outerX, PARAPET_H, PARAPET_T]}
            position={[0, HEIGHT + PARAPET_H / 2, -outerZ + PARAPET_T / 2]}
            color={COLORS.dark}
          />
          <Block
            size={[PARAPET_T, PARAPET_H, 2 * outerZ - 2 * PARAPET_T]}
            position={[outerX - PARAPET_T / 2, HEIGHT + PARAPET_H / 2, 0]}
            color={COLORS.dark}
          />
          <Block
            size={[PARAPET_T, PARAPET_H, 2 * outerZ - 2 * PARAPET_T]}
            position={[-outerX + PARAPET_T / 2, HEIGHT + PARAPET_H / 2, 0]}
            color={COLORS.dark}
          />
        </>
      )}
      {children}
    </group>
  );
});
