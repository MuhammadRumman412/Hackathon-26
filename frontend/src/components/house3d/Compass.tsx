import { memo, useEffect, useMemo } from "react";
import { MergeStatic } from "./MergeStatic";
import { COLORS } from "./palette";
import { radialTexture } from "./radial";

export const GROUND_RADIUS = 13.5;
// The ground disc runs past GROUND_RADIUS and fades to nothing, so the plot melts into the page.
const FADE_RADIUS = 18;
const RING_RADIUS = 10;
const LETTER_RADIUS = 11.8;
const LETTER_SIZE = 1.1;
const STROKE = 0.17;
// Solid out past the compass letters (~12.5 of 18), then a soft fall-off to the rim.
const GROUND_STOPS: [number, number][] = [
  [0, 1],
  [0.7, 1],
  [0.84, 0.5],
  [0.94, 0.12],
  [1, 0],
];

type Point = [number, number];
type Stroke = [Point, Point];

// Block letters in a unit-high box (x right, y up). Width is the box width.
const LETTERS: Record<"N" | "E" | "S" | "W", { width: number; strokes: Stroke[] }> = {
  N: {
    width: 0.7,
    strokes: [
      [[0, 0], [0, 1]],
      [[0, 1], [0.7, 0]],
      [[0.7, 0], [0.7, 1]],
    ],
  },
  E: {
    width: 0.62,
    strokes: [
      [[0, 0], [0, 1]],
      [[0, 1], [0.62, 1]],
      [[0, 0.5], [0.52, 0.5]],
      [[0, 0], [0.62, 0]],
    ],
  },
  S: {
    width: 0.62,
    strokes: [
      [[0.62, 1], [0, 1]],
      [[0, 1], [0, 0.5]],
      [[0, 0.5], [0.62, 0.5]],
      [[0.62, 0.5], [0.62, 0]],
      [[0.62, 0], [0, 0]],
    ],
  },
  W: {
    width: 0.92,
    strokes: [
      [[0, 1], [0.22, 0]],
      [[0.22, 0], [0.46, 0.62]],
      [[0.46, 0.62], [0.7, 0]],
      [[0.7, 0], [0.92, 1]],
    ],
  },
};

/** A letter lying flat on the ground, its top pointing north (-Z). */
function GroundLetter({ letter, x, z }: { letter: keyof typeof LETTERS; x: number; z: number }) {
  const { width, strokes } = LETTERS[letter];
  return (
    <group position={[x, 0.02, z]} scale={LETTER_SIZE}>
      {strokes.map(([[x1, y1], [x2, y2]], i) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const length = Math.hypot(dx, dy) + STROKE / LETTER_SIZE;
        // Letter space (x, y) maps to ground (x, -z).
        const cx = (x1 + x2) / 2 - width / 2;
        const cy = (y1 + y2) / 2 - 0.5;
        return (
          <mesh key={i} position={[cx, 0, -cy]} rotation={[0, Math.atan2(dy, dx), 0]} receiveShadow>
            <boxGeometry args={[length, 0.02, STROKE / LETTER_SIZE]} />
            <meshStandardMaterial color={COLORS.compass} roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
}

export const Compass = memo(function Compass() {
  const fade = useMemo(() => radialTexture(GROUND_STOPS), []);
  useEffect(() => () => fade.dispose(), [fade]);
  return (
    <MergeStatic>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow renderOrder={-1}>
        <circleGeometry args={[FADE_RADIUS, 96]} />
        <meshStandardMaterial color={COLORS.ground} roughness={1} alphaMap={fade} transparent depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <ringGeometry args={[RING_RADIUS - 0.05, RING_RADIUS + 0.05, 128]} />
        <meshStandardMaterial color={COLORS.compass} roughness={1} transparent opacity={0.45} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const bearing = (i * Math.PI) / 4;
        const cardinal = i % 2 === 0;
        const len = cardinal ? 0.8 : 0.4;
        const r = RING_RADIUS + len / 2 - 0.05;
        return (
          <mesh
            key={i}
            position={[Math.sin(bearing) * r, 0.015, -Math.cos(bearing) * r]}
            rotation={[0, -bearing, 0]}
            receiveShadow
          >
            <boxGeometry args={[cardinal ? 0.12 : 0.08, 0.02, len]} />
            <meshStandardMaterial color={COLORS.compass} roughness={1} transparent opacity={0.6} />
          </mesh>
        );
      })}
      <GroundLetter letter="N" x={0} z={-LETTER_RADIUS} />
      <GroundLetter letter="E" x={LETTER_RADIUS} z={0} />
      <GroundLetter letter="S" x={0} z={LETTER_RADIUS} />
      <GroundLetter letter="W" x={-LETTER_RADIUS} z={0} />
    </MergeStatic>
  );
});
