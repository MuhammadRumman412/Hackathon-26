import { Suspense, lazy, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  ExtrudeGeometry,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type Texture,
} from "three";
import { Compass, GROUND_RADIUS } from "../house3d/Compass";
import { Sun, SunPath, usePrefersReducedMotion } from "../house3d/HouseScene";
import { COLORS } from "../house3d/palette";
import { DAY_OF_YEAR, SEASON_LABEL, formatHour, solarPosition, sunVector, type Season, type SunPosition } from "../house3d/sun";
import { loadWalkthrough } from "../../lib/chunks";
import {
  BoxBatch,
  CUT,
  buildBoxes,
  centroid,
  frameOf,
  maxRoofHeight,
  offsetPolygon,
  planBounds,
  pointInPolygon,
  polygonArea,
  seeded,
  type Batch,
  type JaaliPanel,
} from "./build";
import type { Airflow, Feature, PassiveDesign, Pt, Reason, Roof, Room, RoomKind } from "./types";

export type PassiveView = "outside" | "inside";

export type HighlightPart = Reason["part"];

const Walkthrough = lazy(loadWalkthrough);

const MIN_HOUR = 5;
const MAX_HOUR = 19;
const PLAY_FROM = 6;
const PLAY_TO = 18.5;
const LOOP_MS = 14_000;
// The house is scaled to sit inside the compass ring the shared sun and ground are drawn for.
const FIT_HOUSE = 8;
// Garden features may spill past the ring but must stay on the ground disc.
const FIT_ALL = 12.5;
const MAX_SCALE = 1.15;
const CAMERA_DISTANCE = { outside: 26, inside: 24 };
const CAMERA_ELEVATION = { outside: 0.6, inside: 1.02 };
const TARGET_Y = { outside: 1.3, inside: 0.2 };

const HL = "#e2b45a";
const AIR_COOL = "#7cc8ff";
const AIR_WARM = "#f2a24a";
const GHOST_OPACITY = 0.08;

const BOX_COLOR: Record<string, string> = {
  "wall:plaster": COLORS.wall,
  "wall:lime-white": "#e6e1d5",
  "wall:brick": "#a9674d",
  "wall:stone": "#a69c88",
  "wall:interior": "#cdc6b6",
  frame: "#2a3138",
  door: "#5c4131",
  glass: COLORS.glass,
  shade: "#c4beb0",
  wood: "#7b5b3f",
  vine: "#4e7f45",
  tower: "#ddd6c6",
  chimney: "#2b3035",
  panel: COLORS.panel,
  rack: COLORS.panelFrame,
};

const FLOOR_COLOR: Record<RoomKind, string> = {
  living: "#c2b498",
  dining: "#bdb095",
  hall: "#b3ab9b",
  kitchen: "#b8ab92",
  bedroom: "#aeb0bc",
  bath: "#a3b3b5",
  stairs: "#a5a196",
  store: "#9c998f",
  sunspace: "#c9a17c",
  verandah: "#a9a496",
  courtyard: "#8b8272",
};
// Dark stone that soaks up the winter sun; light enough on screen for the sun patches to read.
const MASS_FLOOR = "#867d72";
const PAVED: Partial<Record<RoomKind, true>> = { courtyard: true, verandah: true, sunspace: true };
const OPEN_AIR: Partial<Record<RoomKind, true>> = { courtyard: true, verandah: true };

/** Which drawn parts light up for each Reason part. */
function lit(highlight: HighlightPart | null, cat: string): boolean {
  switch (highlight) {
    case "shading":
      return cat === "shade" || cat === "wood" || cat === "vine";
    case "windows":
      return cat === "glass";
    case "mass":
      return cat.startsWith("mass:");
    case "ventilation":
      return cat === "tower" || cat === "chimney";
    case "landscape":
      return cat === "vine" || cat === "landscape";
    case "roof":
      return cat === "roof" || cat === "panel";
    default:
      return false;
  }
}

function BoxMesh({ batch, highlight, inside }: { batch: Batch; highlight: HighlightPart | null; inside: boolean }) {
  const on = lit(highlight, batch.cat);
  const glass = batch.cat === "glass";
  const mass = batch.cat.startsWith("mass:");
  const color = BOX_COLOR[batch.cat] ?? BOX_COLOR[batch.cat.replace("mass:", "wall:")] ?? COLORS.wall;
  if (glass) {
    return (
      <mesh geometry={batch.geometry} renderOrder={2}>
        <meshStandardMaterial
          color={on ? "#a9dcff" : color}
          emissive={on ? "#5fb4ff" : "#000000"}
          emissiveIntensity={on ? 0.9 : 0}
          roughness={0.1}
          metalness={0.2}
          transparent
          opacity={on ? 0.75 : inside ? 0.25 : 0.4}
          depthWrite={false}
        />
      </mesh>
    );
  }
  return (
    <mesh geometry={batch.geometry} castShadow receiveShadow={!batch.ghost}>
      <meshStandardMaterial
        color={on && mass ? "#dca56a" : color}
        emissive={on ? HL : "#000000"}
        emissiveIntensity={on ? (mass ? 0.25 : 0.55) : 0}
        roughness={batch.cat === "panel" ? 0.35 : 0.9}
        metalness={batch.cat === "panel" ? 0.3 : 0}
        transparent={batch.ghost}
        opacity={batch.ghost ? (on ? 0.35 : GHOST_OPACITY) : 1}
        depthWrite={!batch.ghost}
      />
    </mesh>
  );
}

/** Greyscale tile pattern (white with dark perforations or grout), generated once. */
function patternTexture(kind: "jaali" | "tiles"): CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  if (kind === "jaali") {
    // Alpha maps read green: white stays, black is cut out. A lattice of diamond holes.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000";
    ctx.beginPath();
    const h = size / 2;
    ctx.moveTo(h, 8);
    ctx.lineTo(size - 8, h);
    ctx.lineTo(h, size - 8);
    ctx.lineTo(8, h);
    ctx.closePath();
    ctx.fill();
    for (const [x, y] of [
      [0, 0],
      [size, 0],
      [0, size],
      [size, size],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#b9b4aa";
    ctx.fillRect(0, 0, size, 3);
    ctx.fillRect(0, 0, 3, size);
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  if (kind === "tiles") t.colorSpace = SRGBColorSpace;
  return t;
}

function Jaali({ panel, texture, color, inside }: { panel: JaaliPanel; texture: Texture; color: string; inside: boolean }) {
  const { frame: f, s0, s1, z0, z1 } = panel;
  const w = s1 - s0;
  const h = z1 - z0;
  const map = useMemo(() => {
    const t = texture.clone();
    t.repeat.set(Math.max(1, Math.round(w / 0.16)), Math.max(1, Math.round(h / 0.16)));
    t.needsUpdate = true;
    return t;
  }, [texture, w, h]);
  useEffect(() => () => map.dispose(), [map]);
  const sm = (s0 + s1) / 2;
  const x = f.p[0] + f.u[0] * sm;
  const y = f.p[1] + f.u[1] * sm;
  return (
    <mesh position={[x, (z0 + z1) / 2, -y]} rotation={[0, Math.atan2(f.u[1], f.u[0]), 0]} castShadow receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial
        color={color}
        alphaMap={map}
        alphaTest={0.5}
        side={DoubleSide}
        roughness={0.9}
        transparent={inside && z1 > CUT}
        opacity={inside && z1 > CUT ? 0.45 : 1}
      />
    </mesh>
  );
}

function Floors({
  rooms,
  massRooms,
  highlight,
  tiles,
}: {
  rooms: Room[];
  massRooms: Set<number>;
  highlight: HighlightPart | null;
  tiles: Texture;
}) {
  const geometries = useMemo(
    () =>
      rooms.map((r) => {
        const g = new ShapeGeometry(new Shape(r.poly.map(([x, y]) => new Vector2(x, y))));
        g.rotateX(-Math.PI / 2);
        return g;
      }),
    [rooms],
  );
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);
  // Rooms see little sky: cut the ambient light on covered floors so the sun patches read.
  const shade = useMemo(() => {
    const t = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  }, []);
  useEffect(() => () => shade.dispose(), [shade]);
  const plan = highlight === "plan";
  const massLit = highlight === "mass";
  return (
    <>
      {rooms.map((r, i) => {
        const mass = massRooms.has(i);
        const paved = mass || PAVED[r.kind];
        return (
          <mesh key={i} geometry={geometries[i]} position={[0, r.kind === "courtyard" ? 0.015 : 0.03, 0]} receiveShadow>
            <meshStandardMaterial
              color={mass ? (massLit ? "#6b5a45" : MASS_FLOOR) : FLOOR_COLOR[r.kind]}
              map={paved ? tiles : null}
              aoMap={OPEN_AIR[r.kind] ? null : shade}
              emissive={plan || (mass && massLit) ? HL : "#000000"}
              emissiveIntensity={plan ? 0.22 : mass && massLit ? 0.3 : 0}
              roughness={mass ? 0.6 : 0.9}
            />
          </mesh>
        );
      })}
    </>
  );
}

function RoofMesh({
  roof,
  wallTop,
  inside,
  highlight,
}: {
  roof: Roof;
  wallTop: number;
  inside: boolean;
  highlight: HighlightPart | null;
}) {
  const parts = useMemo(() => {
    const out: { geometry: BufferGeometry; color: string; lit: boolean }[] = [];
    const poly = offsetPolygon(roof.poly, roof.eave ?? 0);
    const slab = (p: Pt[], top: number, thick: number) => {
      const g = new ExtrudeGeometry(new Shape(p.map(([x, y]) => new Vector2(x, y))), {
        depth: thick,
        bevelEnabled: false,
      });
      g.rotateX(-Math.PI / 2);
      g.translate(0, top - thick, 0);
      return g;
    };
    switch (roof.kind) {
      case "cool-white":
        out.push({ geometry: slab(poly, roof.height, 0.25), color: "#e3e5e0", lit: true });
        break;
      case "flat-insulated": {
        out.push({ geometry: slab(poly, roof.height, 0.3), color: COLORS.roof, lit: true });
        const parapet = new BoxBatch(false);
        poly.forEach((a, i) => {
          const f = frameOf(a, poly[(i + 1) % poly.length]);
          parapet.box("p", f, 0, f.length, -0.15, 0, roof.height, roof.height + 0.5);
        });
        for (const b of parapet.merged()) out.push({ geometry: b.geometry, color: "#9fa398", lit: true });
        break;
      }
      case "green": {
        out.push({ geometry: slab(poly, roof.height - 0.1, 0.25), color: COLORS.roof, lit: false });
        out.push({ geometry: slab(offsetPolygon(poly, -0.25), roof.height + 0.05, 0.15), color: "#557f48", lit: true });
        break;
      }
      case "vault": {
        // Barrel along the long axis of the roof outline, springing from the slab under it.
        let best = 0;
        let axis: Pt = [1, 0];
        poly.forEach((a, i) => {
          const b = poly[(i + 1) % poly.length];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l > best) {
            best = l;
            axis = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
          }
        });
        let s0 = Infinity;
        let s1 = -Infinity;
        let o0 = Infinity;
        let o1 = -Infinity;
        for (const [x, y] of poly) {
          const s = x * axis[0] + y * axis[1];
          const o = x * axis[1] - y * axis[0];
          s0 = Math.min(s0, s);
          s1 = Math.max(s1, s);
          o0 = Math.min(o0, o);
          o1 = Math.max(o1, o);
        }
        const r = (o1 - o0) / 2;
        // Springs from the wall top; Roof.height is the crown.
        const rise = Math.min(r, Math.max(r * 0.35, roof.height - wallTop));
        const spring = roof.height - rise;
        out.push({ geometry: slab(poly, spring, 0.2), color: "#bfb39d", lit: false });
        const g = new CylinderGeometry(r, r, s1 - s0, 40, 1, false, 0, Math.PI);
        g.rotateZ(Math.PI / 2);
        g.scale(1, rise / r, 1);
        g.rotateY(Math.atan2(axis[1], axis[0]));
        const sm = (s0 + s1) / 2;
        const om = (o0 + o1) / 2;
        g.translate(axis[0] * sm + axis[1] * om, spring, -(axis[1] * sm - axis[0] * om));
        out.push({ geometry: g, color: "#d2c3a9", lit: true });
        break;
      }
    }
    return out;
  }, [roof, wallTop]);
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts]);

  const shrubs = useMemo(() => {
    if (roof.kind !== "green") return [];
    const rand = seeded(Math.round(Math.abs(polygonArea(roof.poly)) * 100));
    const inner = offsetPolygon(roof.poly, -0.4);
    const xs = inner.map((p) => p[0]);
    const ys = inner.map((p) => p[1]);
    const out: [number, number, number][] = [];
    for (let i = 0; i < 400 && out.length < Math.abs(polygonArea(inner)) / 1.6; i++) {
      const p: Pt = [
        Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs)),
        Math.min(...ys) + rand() * (Math.max(...ys) - Math.min(...ys)),
      ];
      if (pointInPolygon(p, inner)) out.push([p[0], roof.height + 0.15, -p[1]]);
    }
    return out;
  }, [roof]);

  const on = highlight === "roof";
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} castShadow receiveShadow>
          {inside ? (
            // Roof off for the plan, but it still shades the rooms so the sun patches are true.
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          ) : (
            <meshStandardMaterial
              color={p.color}
              emissive={on && p.lit ? HL : "#000000"}
              emissiveIntensity={on && p.lit ? 0.4 : 0}
              roughness={0.9}
            />
          )}
        </mesh>
      ))}
      {!inside &&
        shrubs.map((pos, i) => (
          <mesh key={i} position={pos} scale={0.25 + (i % 3) * 0.08} castShadow>
            <icosahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color={i % 2 ? "#4b7a3f" : "#5f8a4a"} flatShading roughness={1} />
          </mesh>
        ))}
    </>
  );
}

function landscapeMaterial(color: string, on: boolean) {
  return (
    <meshStandardMaterial color={color} emissive={on ? HL : "#000000"} emissiveIntensity={on ? 0.35 : 0} roughness={0.95} flatShading />
  );
}

function Tree({ ft, season, on }: { ft: Feature; season: Season; on: boolean }) {
  const h = ft.height ?? 6;
  const cr = (ft.size?.[0] ?? 4.5) / 2;
  const trunkH = h - cr * 1.2;
  return (
    <group position={[ft.at[0], 0, -ft.at[1]]}>
      <mesh position={[0, trunkH / 2, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.22, trunkH, 8]} />
        {landscapeMaterial("#6b5240", on)}
      </mesh>
      {season === "june" ? (
        <group position={[0, h - cr * 0.85, 0]}>
          <mesh castShadow scale={[cr * 0.8, cr * 0.62, cr * 0.8]}>
            <icosahedronGeometry args={[1, 1]} />
            {landscapeMaterial("#4f7d46", on)}
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2 + 0.4;
            return (
              <mesh
                key={i}
                castShadow
                position={[Math.cos(a) * cr * 0.5, -cr * 0.12 + (i % 2) * 0.25, Math.sin(a) * cr * 0.5]}
                scale={cr * 0.48}
              >
                <icosahedronGeometry args={[1, 1]} />
                {landscapeMaterial(i % 2 ? "#5a8a4c" : "#46733f", on)}
              </mesh>
            );
          })}
        </group>
      ) : (
        // Deciduous: bare branches in December let the low winter sun through.
        <group position={[0, trunkH * 0.9, 0]}>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const len = cr * (0.9 + (i % 2) * 0.3);
            const tilt = 0.55 + (i % 3) * 0.12;
            return (
              <group key={i} rotation={[0, (i * Math.PI) / 3 + 0.3, 0]}>
                <mesh position={[Math.sin(tilt) * len * 0.5, Math.cos(tilt) * len * 0.5, 0]} rotation={[0, 0, -tilt]} castShadow>
                  <cylinderGeometry args={[0.03, 0.07, len, 5]} />
                  {landscapeMaterial("#6b5240", on)}
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
}

function Palm({ ft, on }: { ft: Feature; on: boolean }) {
  const h = ft.height ?? 7;
  const fronds = 9;
  return (
    <group position={[ft.at[0], 0, -ft.at[1]]}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.2, h, 8]} />
        {landscapeMaterial("#7d6650", on)}
      </mesh>
      <group position={[0, h, 0]}>
        {Array.from({ length: fronds }, (_, i) => (
          <group key={i} rotation={[0, (i * Math.PI * 2) / fronds, 0]}>
            <mesh position={[1.05, -0.3, 0]} rotation={[0, 0, -0.45 - (i % 3) * 0.1]} castShadow>
              <boxGeometry args={[2.3, 0.04, 0.45]} />
              {landscapeMaterial(i % 2 ? "#4f7f45" : "#5d8f4f", on)}
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function Water({ ft, on }: { ft: Feature; on: boolean }) {
  const [w, d] = ft.size ?? [2, 2];
  return (
    <group position={[ft.at[0], 0, -ft.at[1]]} rotation={[0, ((ft.facing ?? 0) * Math.PI) / 180, 0]}>
      <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.3, 0.34, d + 0.3]} />
        <meshStandardMaterial color="#9a9284" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <boxGeometry args={[w, 0.1, d]} />
        <meshStandardMaterial
          color="#3d87b8"
          emissive={on ? "#5fb4ff" : "#1b4f73"}
          emissiveIntensity={on ? 0.7 : 0.25}
          metalness={0.4}
          roughness={0.12}
        />
      </mesh>
    </group>
  );
}

/** Arrows streaming along one airflow path; static when `animate` is off. */
function AirflowArrows({ flow, color, bold, animate }: { flow: Airflow; color: string; bold: boolean; animate: boolean }) {
  const curve = useMemo(
    () =>
      new CatmullRomCurve3(
        flow.path.map(([x, y, h]) => new Vector3(x, h, -y)),
        false,
        "centripetal",
      ),
    [flow],
  );
  const points = useMemo(() => curve.getSpacedPoints(Math.max(24, flow.path.length * 16)), [curve, flow.path.length]);
  const length = useMemo(() => curve.getLength(), [curve]);
  const count = Math.max(2, Math.round(length / 1.4));
  const ref = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const place = useMemo(() => {
    const up = new Vector3(0, 1, 0);
    return (offset: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      for (let i = 0; i < count; i++) {
        const t = (((i + offset) / count) % 1 + 1) % 1;
        dummy.position.copy(curve.getPointAt(t));
        dummy.quaternion.setFromUnitVectors(up, curve.getTangentAt(t));
        dummy.scale.setScalar(bold ? 1.45 : 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
  }, [count, curve, dummy, bold]);

  useLayoutEffect(() => place(0.5), [place]);
  useFrame(({ clock }) => {
    if (animate) place(clock.elapsedTime * (1.1 / 1.4));
  });

  return (
    <>
      <Line
        points={points}
        color={color}
        lineWidth={bold ? 4 : 2}
        dashed
        dashSize={0.3}
        gapSize={0.22}
        transparent
        opacity={0.9}
        depthTest={false}
        renderOrder={5}
      />
      <instancedMesh ref={ref} args={[undefined, undefined, count]} renderOrder={6} frustumCulled={false}>
        <coneGeometry args={[0.15, 0.42, 10]} />
        <meshBasicMaterial color={color} toneMapped={false} depthTest={false} transparent />
      </instancedMesh>
    </>
  );
}

function CompassArrow({
  from,
  bearing,
  length,
  y,
  color,
  label,
}: {
  from: Pt;
  bearing: number;
  length: number;
  y: number;
  color: string;
  label: string;
}) {
  const r = (bearing * Math.PI) / 180;
  const dir: [number, number] = [Math.sin(r), -Math.cos(r)];
  const tip: [number, number, number] = [dir[0] * length, y, dir[1] * length];
  return (
    <group position={[from[0], 0, -from[1]]}>
      <Line points={[[0, y, 0], tip]} color={color} lineWidth={5} transparent depthTest={false} renderOrder={7} />
      <group position={tip} rotation={[0, -r, 0]}>
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <mesh renderOrder={7}>
            <coneGeometry args={[0.45, 1.1, 12]} />
            <meshBasicMaterial color={color} depthTest={false} transparent toneMapped={false} />
          </mesh>
        </group>
      </group>
      <Html position={[dir[0] * (length + 1), y, dir[1] * (length + 1)]} center zIndexRange={[30, 20]}>
        <span className="pointer-events-none whitespace-nowrap rounded bg-plaster/90 px-1.5 py-0.5 text-[11px] font-semibold" style={{ color }}>
          {label}
        </span>
      </Html>
    </group>
  );
}

function RoomLabels({ rooms }: { rooms: Room[] }) {
  return (
    <>
      {rooms.map((r, i) => {
        const [x, y] = centroid(r.poly);
        const small = Math.abs(polygonArea(r.poly)) < 7;
        return (
          <Html key={i} position={[x, CUT + 0.15, -y]} center zIndexRange={[20, 0]}>
            <span
              className={`pointer-events-none block whitespace-nowrap rounded border border-line bg-plaster/85 px-1.5 py-0.5 font-medium leading-tight text-ink ${
                small ? "text-[10px]" : "text-[11.5px]"
              }`}
            >
              {r.name}
            </span>
          </Html>
        );
      })}
    </>
  );
}

/**
 * Extra sunlight for the plan view. Indoors the sky light is weak next to the sun, but on screen the shared
 * lighting is tuned for the outside; this second, shadowed light from the same sun makes the patches the
 * windows let in stand out against the shaded floor.
 */
function PatchLight({ position }: { position: SunPosition }) {
  const up = Math.min(1, Math.max(0, (position.altitude + 0.02) / 0.14));
  if (up <= 0) return null;
  const e = GROUND_RADIUS;
  return (
    <directionalLight
      position={sunVector({ altitude: Math.max(position.altitude, 0.02), azimuth: position.azimuth }, 30)}
      color="#fff1d8"
      intensity={2.4 * up}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
      shadow-camera-left={-e}
      shadow-camera-right={e}
      shadow-camera-top={e}
      shadow-camera-bottom={-e}
      shadow-camera-near={1}
      shadow-camera-far={60}
    />
  );
}

/** Frames the camera on the house from its main side, and steps back on narrow canvases. */
function CameraRig({ view, bearing }: { view: PassiveView; bearing: number }) {
  const connected = useThree((s) => s.events.connected as HTMLElement | undefined);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; update: () => void } | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    connected?.style.setProperty("touch-action", "pan-y");
  }, [connected]);

  useEffect(() => {
    const distance = CAMERA_DISTANCE[view] * Math.max(1, 1.3 / aspect);
    const el = CAMERA_ELEVATION[view];
    const r = (bearing * Math.PI) / 180;
    const flat = Math.cos(el) * distance;
    const ty = TARGET_Y[view];
    camera.position.set(Math.sin(r) * flat, ty + Math.sin(el) * distance, -Math.cos(r) * flat);
    camera.lookAt(0, ty, 0);
    if (controls) {
      controls.target.set(0, ty, 0);
      controls.update();
    }
    invalidate();
  }, [view, bearing, aspect, camera, controls, invalidate]);

  return null;
}

export function HouseModel({
  design,
  view,
  season,
  flows,
  highlight,
  animateAir,
  doorsOpen = false,
}: {
  design: PassiveDesign;
  view: PassiveView;
  season: Season;
  /** Airflow paths for the season and time shown. */
  flows: Airflow[];
  highlight: HighlightPart | null;
  animateAir: boolean;
  /** Swing the outside doors open (the walkthrough walks in through them). */
  doorsOpen?: boolean;
}) {
  const inside = view === "inside";
  const leafy = season === "june" ? 0.85 : 0.22;
  const { batches, jaalis } = useMemo(() => buildBoxes(design, inside, leafy, doorsOpen), [design, inside, leafy, doorsOpen]);
  useEffect(() => () => batches.forEach((b) => b.geometry.dispose()), [batches]);
  const jaaliTexture = useMemo(() => patternTexture("jaali"), []);
  const tiles = useMemo(() => {
    const t = patternTexture("tiles");
    t.repeat.set(1 / 0.6, 1 / 0.6);
    return t;
  }, []);
  useEffect(
    () => () => {
      jaaliTexture.dispose();
      tiles.dispose();
    },
    [jaaliTexture, tiles],
  );

  const massRooms = useMemo(() => {
    const out = new Set<number>();
    for (const ft of design.features) {
      if (ft.kind !== "thermal-mass-floor") continue;
      const i = design.rooms.findIndex((r) => pointInPolygon(ft.at, r.poly));
      if (i >= 0) out.add(i);
    }
    return out;
  }, [design]);

  const flowColor = (a: Airflow) => {
    if (a.season !== "all") return a.season === "summer" ? AIR_COOL : AIR_WARM;
    if (a.time !== "all") return a.time === "night" ? AIR_COOL : AIR_WARM;
    return season === "june" ? AIR_COOL : AIR_WARM;
  };
  const top = maxRoofHeight(design);
  const bounds = useMemo(() => planBounds(design), [design]);
  // Top of the walls under each roof, where a vault springs from.
  const wallTops = useMemo(
    () =>
      design.roofs.map((r) => {
        const near = offsetPolygon(r.poly, 0.3);
        let top = 0;
        for (const w of design.walls) {
          const mid: Pt = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
          if (w.height <= r.height && pointInPolygon(mid, near)) top = Math.max(top, w.height);
        }
        return top || r.height - 1;
      }),
    [design],
  );
  const exteriorFinish = design.walls.find((w) => w.exterior)?.finish ?? "plaster";
  const jaaliColor = exteriorFinish === "brick" ? BOX_COLOR["wall:brick"] : "#c9a27c";

  return (
    <group>
      <Floors rooms={design.rooms} massRooms={massRooms} highlight={highlight} tiles={tiles} />
      {batches.map((b) => (
        <BoxMesh key={b.key} batch={b} highlight={highlight} inside={inside} />
      ))}
      {jaalis.map((p, i) => (
        <Jaali key={i} panel={p} texture={jaaliTexture} color={jaaliColor} inside={inside} />
      ))}
      {design.roofs.map((r, i) => (
        <RoofMesh key={i} roof={r} wallTop={wallTops[i]} inside={inside} highlight={highlight} />
      ))}
      {design.features.map((ft, i) => {
        const on = highlight === "landscape";
        switch (ft.kind) {
          case "tree":
            return <Tree key={i} ft={ft} season={season} on={on} />;
          case "palm":
            return <Palm key={i} ft={ft} on={on} />;
          case "water":
            return <Water key={i} ft={ft} on={on} />;
          case "thermal-mass-floor":
            if (massRooms.size > 0 && design.rooms.some((r) => pointInPolygon(ft.at, r.poly))) return null;
            return (
              <mesh key={i} position={[ft.at[0], 0.04, -ft.at[1]]} receiveShadow>
                <boxGeometry args={[ft.size?.[0] ?? 3, 0.02, ft.size?.[1] ?? 3]} />
                <meshStandardMaterial color={MASS_FLOOR} roughness={0.6} />
              </mesh>
            );
          default:
            return null;
        }
      })}
      {flows.map((a, i) => (
        <AirflowArrows key={`${a.label}-${i}`} flow={a} color={flowColor(a)} bold={highlight === "ventilation"} animate={animateAir} />
      ))}
      {inside && <RoomLabels rooms={design.rooms} />}
      {highlight === "orientation" && (
        <>
          <CompassArrow from={bounds.center} bearing={0} length={bounds.house * 0.6} y={top + 1.4} color={COLORS.compass} label="North" />
          <CompassArrow
            from={bounds.center}
            bearing={design.mainFacing}
            length={bounds.house * 0.85}
            y={top + 1.4}
            color={HL}
            label="Main side"
          />
        </>
      )}
    </group>
  );
}

export default function PassiveScene({
  design,
  view = "outside",
  highlight = null,
  defaultSeason = "june",
  defaultHour = 15,
  canvasClassName = "aspect-[16/11]",
}: {
  design: PassiveDesign;
  view?: PassiveView;
  highlight?: HighlightPart | null;
  defaultSeason?: Season;
  defaultHour?: number;
  canvasClassName?: string;
}) {
  const sliderId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const [hour, setHour] = useState(defaultHour);
  const [season, setSeason] = useState<Season>(defaultSeason);
  const [playing, setPlaying] = useState(false);
  const [walking, setWalking] = useState(false);
  const viewBox = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const animating = playing && !reducedMotion && !walking;

  useEffect(() => {
    if (!animating) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = ((now - last) / LOOP_MS) * (PLAY_TO - PLAY_FROM);
      last = now;
      setHour((h) => {
        const next = Math.max(PLAY_FROM, h + step);
        return next > PLAY_TO ? next - (PLAY_TO - PLAY_FROM) : next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animating]);

  const lat = design.climate.latitude;
  const dayOfYear = DAY_OF_YEAR[season];
  const sun = solarPosition(lat, dayOfYear, hour);
  const sunUp = sun.altitude > 0;
  const timeText = `${formatHour(hour)}, ${SEASON_LABEL[season]}`;
  const stop = () => setPlaying(false);

  const fit = useMemo(() => {
    const { center, house, all } = planBounds(design);
    const scale = Math.min(MAX_SCALE, FIT_HOUSE / house, FIT_ALL / all);
    return { scale, position: [-center[0] * scale, 0, center[1] * scale] as [number, number, number] };
  }, [design]);
  const flows = useMemo(
    () =>
      design.airflow.filter(
        (a) =>
          (a.season === "all" || a.season === (season === "june" ? "summer" : "winter")) &&
          (a.time === "all" || a.time === (sunUp ? "day" : "night")),
      ),
    [design, season, sunUp],
  );
  // Outside: look at the main (sunny) front. Inside: look from behind, across the rooms towards the
  // sunny side, so the sun patches lie in plain view and the sun's glow sits beyond the house.
  const cameraBearing = view === "inside" ? design.mainFacing + 180 + 25 : design.mainFacing + 28;

  return (
    <div className="flex w-full flex-col">
      {/* isolate: the room labels stack inside the canvas, never over the page's floating UI. */}
      <div ref={viewBox} className={`relative isolate w-full ${canvasClassName}`}>
        {/* data-lenis-prevent-wheel: the wheel zooms the house here instead of also scrolling the page. */}
        <div className="fade-edges absolute inset-0" data-lenis-prevent-wheel aria-hidden="true">
          <Canvas
            shadows="percentage"
            flat
            frameloop={walking ? "never" : flows.length > 0 && !reducedMotion ? "always" : "demand"}
            dpr={[1, 2]}
            camera={{ position: [0, 20, 25], fov: 38, near: 0.5, far: 200 }}
            gl={{ antialias: true, alpha: true }}
          >
            <Sun position={sun} />
            {view === "inside" && <PatchLight position={sun} />}
            <SunPath lat={lat} dayOfYear={dayOfYear} />
            <Compass />
            <group position={fit.position} scale={fit.scale}>
              <HouseModel
                design={design}
                view={view}
                season={season}
                flows={flows}
                highlight={highlight}
                animateAir={!reducedMotion}
              />
            </group>
            <OrbitControls
              makeDefault
              enableDamping
              enablePan={false}
              minDistance={9}
              maxDistance={60}
              minPolarAngle={0.12}
              maxPolarAngle={Math.PI / 2 - 0.08}
            />
            <CameraRig view={view} bearing={cameraBearing} />
          </Canvas>
        </div>
        <button
          ref={enterButton}
          type="button"
          onClick={() => {
            stop();
            setWalking(true);
          }}
          className="absolute bottom-4 left-1/2 z-10 inline-flex min-h-12 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-sun px-5 font-bold text-plaster shadow-[0_0_28px_rgba(226,180,90,0.5)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M4 17V3h9v14M13 5l3 1v11H2M10 10.5v.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Enter the house
        </button>
      </div>
      {walking && (
        <Suspense fallback={null}>
          <Walkthrough
            design={design}
            season={season}
            hour={hour}
            from={() => viewBox.current?.getBoundingClientRect() ?? null}
            onClose={(state) => {
              setSeason(state.season);
              setHour(state.hour);
              setWalking(false);
              enterButton.current?.focus({ preventScroll: true });
            }}
          />
        </Suspense>
      )}

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-3 py-3 text-sm text-ink">
        <div className="min-w-[13rem] flex-1">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <label htmlFor={sliderId} className="font-medium">
              Time of day
            </label>
            <output htmlFor={sliderId} aria-live="off" className="tabular-nums text-ink-soft">
              {timeText}
              {!sunUp && " (sun down)"}
            </output>
          </div>
          <input
            id={sliderId}
            type="range"
            min={MIN_HOUR}
            max={MAX_HOUR}
            step={0.25}
            value={hour}
            aria-valuetext={timeText}
            onPointerDown={stop}
            onKeyDown={stop}
            onChange={(e) => {
              stop();
              setHour(Number(e.target.value));
            }}
            className="block h-6 w-full cursor-pointer accent-shade focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Day of the year" className="inline-flex rounded-full border border-ink/25 p-0.5">
            {(["june", "december"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={season === s}
                onClick={() => {
                  stop();
                  setSeason(s);
                }}
                className={`min-h-11 rounded-full px-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade ${
                  season === s ? "bg-shade text-plaster" : "text-ink hover:bg-ink/10"
                }`}
              >
                {SEASON_LABEL[s]}
              </button>
            ))}
          </div>
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="min-h-11 rounded-full border border-ink/25 px-4 font-medium hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade"
            >
              {playing ? "Pause sun" : "Play sun"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
