import { Html } from "@react-three/drei";
import { memo, useMemo } from "react";
import { Color } from "three";
import type { Layout, Room, RoomKind } from "./layout";
import { sunOnSide } from "./layout";
import { COLORS } from "./palette";
import type { SunPosition } from "./sun";

const FLOOR_Y = 0.05;
const PARTITION_H = 2.2; // below the outer walls, so the plan reads from above
const PARTITION_T = 0.1;
const EDGE = 0.01;

// Muted floor colours per kind of room; sunlit rooms warm up towards the sun colour.
const FLOOR: Record<RoomKind, string> = {
  buffer: "#7c7f86",
  bedroom: "#6f8aa6",
  living: "#7f9a83",
  kitchen: "#a08c6c",
  hall: "#5d6660",
};
const SUNLIT = new Color(COLORS.sun);

/** Interior walls: every room edge that isn't an outer wall, once each. */
function partitions(rooms: Room[], halfW: number, halfD: number) {
  const seen = new Map<string, { x: number; z: number; length: number; alongX: boolean }>();
  for (const r of rooms) {
    const edges = [
      { x: (r.x0 + r.x1) / 2, z: r.z0, length: r.x1 - r.x0, alongX: true },
      { x: (r.x0 + r.x1) / 2, z: r.z1, length: r.x1 - r.x0, alongX: true },
      { x: r.x0, z: (r.z0 + r.z1) / 2, length: r.z1 - r.z0, alongX: false },
      { x: r.x1, z: (r.z0 + r.z1) / 2, length: r.z1 - r.z0, alongX: false },
    ];
    for (const e of edges) {
      const outer = e.alongX ? Math.abs(Math.abs(e.z) - halfD) < EDGE : Math.abs(Math.abs(e.x) - halfW) < EDGE;
      if (!outer) seen.set(`${e.x.toFixed(2)}:${e.z.toFixed(2)}:${e.alongX}`, e);
    }
  }
  return [...seen.values()];
}

/** The room plan inside the house, in the house model's own frame. Rooms in direct sun glow warm. */
export const Rooms = memo(function Rooms({ layout, sun }: { layout: Layout; sun: SunPosition }) {
  const walls = useMemo(() => partitions(layout.rooms, 6, 5), [layout]);
  return (
    <group>
      {layout.rooms.map((room) => {
        const lit = room.side !== null && sunOnSide(layout.bearings[room.side], sun);
        const color = lit ? new Color(FLOOR[room.kind]).lerp(SUNLIT, 0.55) : FLOOR[room.kind];
        const cx = (room.x0 + room.x1) / 2;
        const cz = (room.z0 + room.z1) / 2;
        return (
          <group key={`${room.name}-${cx}-${cz}`}>
            <mesh position={[cx, FLOOR_Y, cz]} receiveShadow>
              <boxGeometry args={[room.x1 - room.x0 - 0.06, 0.02, room.z1 - room.z0 - 0.06]} />
              <meshStandardMaterial color={color} roughness={0.9} />
            </mesh>
            <Html center position={[cx, 0.4, cz]} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
              <span
                className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold shadow ${
                  lit ? "bg-sun text-plaster" : "bg-plaster/85 text-ink"
                }`}
              >
                {room.name}
                {lit && " ☀"}
              </span>
            </Html>
          </group>
        );
      })}
      {walls.map((w) => (
        <mesh key={`${w.x}:${w.z}:${w.alongX}`} position={[w.x, PARTITION_H / 2, w.z]} castShadow receiveShadow>
          <boxGeometry args={w.alongX ? [w.length, PARTITION_H, PARTITION_T] : [PARTITION_T, PARTITION_H, w.length]} />
          <meshStandardMaterial color={COLORS.wall} roughness={0.92} />
        </mesh>
      ))}
    </group>
  );
});
