// Furniture for the first-person walk-through, at real scale (1 unit = 1 m). The layout (furnitureLayout.ts) is
// merged into one mesh per material; only the ceiling fan rotors are separate, so they can turn.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PassiveDesign } from "../passive/types";
import type { Clearance } from "./nav";
import { MATS, layoutFurniture, rotorParts, type Mat, type Part } from "./furnitureLayout";

const LIGHT_COLOR = "#ffd9a0";
const LIGHT_REACH = 9;
const GLOW_ON = 1.6;
/** Ceiling fan speed, radians per second (a slow, readable turn). */
const FAN_SPEED = 7;

function partGeometry(p: Part): BufferGeometry {
  let g: BufferGeometry;
  if (p.shape === "box") g = new BoxGeometry(p.w, p.h, p.d);
  else {
    g = p.shape === "sphere" ? new SphereGeometry(0.5, 10, 7) : new CylinderGeometry(0.5 * (p.taper ?? 1), 0.5, 1, p.seg ?? 12);
    if (p.axis === "x") g.rotateZ(-Math.PI / 2);
    else if (p.axis === "z") g.rotateX(Math.PI / 2);
    g.scale(p.w, p.h, p.d);
  }
  if (p.tilt) g.rotateX(p.tilt);
  if (p.pitch) g.rotateZ(p.pitch);
  g.rotateY(p.yaw);
  g.translate(p.x, p.z, -p.y);
  return g;
}

/** One merged geometry per material. */
function mergeParts(parts: Part[]): [Mat, BufferGeometry][] {
  const groups = new Map<Mat, BufferGeometry[]>();
  for (const p of parts) {
    const list = groups.get(p.mat);
    const g = partGeometry(p);
    if (list) list.push(g);
    else groups.set(p.mat, [g]);
  }
  const out: [Mat, BufferGeometry][] = [];
  for (const [mat, list] of groups) {
    const merged = mergeGeometries(list);
    for (const g of list) g.dispose();
    if (merged) out.push([mat, merged]);
  }
  return out;
}

function Material({ mat, lightsOn }: { mat: Mat; lightsOn: boolean }) {
  const spec = MATS[mat];
  const glow = "glow" in spec && spec.glow;
  return (
    <meshStandardMaterial
      color={spec.color}
      roughness={spec.roughness}
      metalness={"metalness" in spec ? spec.metalness : 0}
      emissive={glow ? LIGHT_COLOR : "#000000"}
      emissiveIntensity={glow && lightsOn ? GLOW_ON : 0}
    />
  );
}

export function Furniture({
  design,
  clear,
  seed,
  summer,
  lightsOn,
  animate,
}: {
  design: PassiveDesign;
  clear: Clearance[];
  /** Each seed gives a new random layout and choice of pieces; the same seed gives the same layout. */
  seed: number;
  /** Ceiling fans turn in summer and stand still in winter. */
  summer: boolean;
  /** Lamps, tubes and a few real lights on when the sun is down. */
  lightsOn: boolean;
  /** False under prefers-reduced-motion: nothing moves. */
  animate: boolean;
}) {
  const built = useMemo(() => {
    const layout = layoutFurniture(design, clear, seed);
    const rotors = new Map<Mat, [Mat, BufferGeometry][]>();
    for (const f of layout.fans) if (!rotors.has(f.mat)) rotors.set(f.mat, mergeParts(rotorParts(f.mat)));
    return { layout, meshes: mergeParts(layout.parts), rotors };
  }, [design, clear, seed]);

  useEffect(
    () => () => {
      for (const [, g] of built.meshes) g.dispose();
      for (const list of built.rotors.values()) for (const [, g] of list) g.dispose();
    },
    [built],
  );

  const fansRef = useRef<Group>(null);
  const spinning = summer && animate;
  useFrame((state, dt) => {
    const fans = fansRef.current;
    if (!spinning || !fans) return;
    for (const f of fans.children) f.rotation.y -= Math.min(dt, 0.1) * FAN_SPEED;
    state.invalidate();
  });

  const { layout, meshes, rotors } = built;
  return (
    <group>
      {meshes.map(([mat, geometry]) => (
        <mesh key={mat} geometry={geometry} castShadow receiveShadow>
          <Material mat={mat} lightsOn={lightsOn} />
        </mesh>
      ))}
      <group ref={fansRef}>
        {layout.fans.map((f, i) => (
          <group key={i} position={[f.at[0], f.z, -f.at[1]]} rotation={[0, f.phase, 0]}>
            {(rotors.get(f.mat) ?? []).map(([mat, geometry]) => (
              <mesh key={mat} geometry={geometry} castShadow receiveShadow>
                <Material mat={mat} lightsOn={lightsOn} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {lightsOn &&
        layout.lights.map((l, i) => (
          <pointLight key={i} position={[l.at[0], l.at[2], -l.at[1]]} color={LIGHT_COLOR} intensity={l.intensity} distance={LIGHT_REACH} decay={2} />
        ))}
    </group>
  );
}
