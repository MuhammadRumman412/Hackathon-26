import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { Group, Matrix4, Mesh, type BufferGeometry, type Material, type MeshStandardMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Bucket = { material: Material; mesh: Mesh; parts: BufferGeometry[] };

const lookOf = (material: Material) => {
  const m = material as Partial<MeshStandardMaterial>;
  return [
    material.type,
    m.color?.getHexString(),
    m.roughness,
    m.metalness,
    material.transparent,
    material.opacity,
    material.depthWrite,
    material.side,
    m.alphaMap?.uuid,
  ].join(",");
};

const shapeOf = (geometry: BufferGeometry) =>
  `${geometry.index ? "i" : "n"}:${Object.keys(geometry.attributes).sort().join("+")}`;

/**
 * Draws a static, many-part model as one mesh per look (material, shadow flags, render order) instead
 * of one per part: a house made of ~200 boxes becomes ~12 draw calls in each of the colour and shadow
 * passes. The children stay mounted but hidden and are rebaked after every render of this component,
 * so they must not hold their own state, animate, or take pointer events.
 */
export function MergeStatic({ children }: { children: ReactNode }) {
  const source = useRef<Group>(null);
  const merged = useRef<Group>(null);
  // The scenes render on demand; adding the rebaked meshes is not a prop change R3F sees.
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    const root = source.current;
    const out = merged.current;
    if (!root || !out) return undefined;
    root.updateMatrixWorld(true);
    const toRoot = root.matrixWorld.clone().invert();
    const local = new Matrix4();
    const buckets = new Map<string, Bucket>();
    root.traverse((object) => {
      if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
      const geometry = object.geometry as BufferGeometry;
      const key = `${lookOf(object.material)}|${object.castShadow}|${object.receiveShadow}|${object.renderOrder}|${shapeOf(geometry)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        const material = (object.material as Material).clone();
        const mesh = new Mesh(undefined, material);
        mesh.castShadow = object.castShadow;
        mesh.receiveShadow = object.receiveShadow;
        mesh.renderOrder = object.renderOrder;
        bucket = { material, mesh, parts: [] };
        buckets.set(key, bucket);
      }
      bucket.parts.push(geometry.clone().applyMatrix4(local.multiplyMatrices(toRoot, object.matrixWorld)));
    });
    for (const { mesh, parts } of buckets.values()) {
      mesh.geometry = mergeGeometries(parts) ?? mesh.geometry;
      parts.forEach((part) => part.dispose());
      out.add(mesh);
    }
    invalidate();
    return () => {
      for (const { mesh, material } of buckets.values()) {
        out.remove(mesh);
        mesh.geometry.dispose();
        material.dispose();
      }
    };
  });

  return (
    <>
      <group ref={source} visible={false}>
        {children}
      </group>
      <group ref={merged} />
    </>
  );
}
