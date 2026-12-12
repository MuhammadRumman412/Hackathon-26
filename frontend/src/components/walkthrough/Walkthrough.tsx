// "Enter the house": the passive design page's 3D view grows to fill the screen, the camera flies in
// through the front door, and the visitor looks around with the cursor and walks room to room.
// Real scale here (1 unit = 1 m, eye at 1.55 m), the same house geometry as the page viewer, the real
// sun for the chosen hour and day, and randomly placed furniture.
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type MutableRefObject,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, useCursor } from "@react-three/drei";
import { AdditiveBlending, Color, MathUtils, Vector3, type CurvePath, type MeshBasicMaterial, type PerspectiveCamera } from "three";
import { usePrefersReducedMotion } from "../house3d/HouseScene";
import { radialTexture } from "../house3d/radial";
import { DAY_OF_YEAR, SEASON_LABEL, formatHour, solarPosition, sunVector, type Season, type SunPosition } from "../house3d/sun";
import { planBounds } from "../passive/build";
import { HouseModel } from "../passive/PassiveScene";
import type { PassiveDesign, Pt } from "../passive/types";
import { Furniture } from "./Furniture";
import { bestHeading, buildNav, roomAt, route, viewDepth, type Nav } from "./nav";
import { walkPath } from "./path";

const EYE = 1.55;
const WALK_SPEED = 1.7; // m/s
const FLY_SECONDS = 3.6;
const EXPAND_MS = 700;
const MIN_HOUR = 5;
const MAX_HOUR = 19;
/** Cursor at the screen edge turns the head this far (radians) either way, and pitch this far. */
const LOOK_YAW = 1.9;
const LOOK_PITCH = 0.6;
/** Past this share of the half-width, the view keeps turning, so the visitor can look all the way round. */
const EDGE = 0.8;
const EDGE_TURN = 1.3; // rad/s at the very edge
/** The page viewer's lens, so the start matches it; inside, a wider one, like standing in a room. */
const FOV = 38;
const INSIDE_FOV = 62;
/** Corners indoors turn tight (they sit next to doors); up in the air on the fly-in they sweep wide. */
const cornerRadius = (corner: Vector3) => (corner.y > EYE + 0.5 ? 3 : 0.5);
/** Raycasts (clicks, hovers) only look at this layer: the invisible walk-here discs. */
const HIT_LAYER = 1;
const GLOW_STOPS: [number, number][] = [
  [0, 1],
  [0.15, 0.7],
  [0.4, 0.2],
  [1, 0],
];

type Phase = "opening" | "flying-in" | "inside" | "flying-out" | "closing";

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const scene = ([x, y]: Pt, h = EYE) => new Vector3(x, h, -y);

/**
 * Where to look while following a path, for progress u (0..1): writes the point into `out` and returns
 * how much it wins over looking along the path (0 = along the path, 1 = straight at the point).
 */
type Focus = (u: number, out: Vector3) => number;

/** The camera's state, shared by the HUD (which asks it to walk) and the render loop (which moves it). */
class Rig {
  pos = new Vector3();
  /** Heading (radians clockwise from north) and pitch the body faces; the cursor turns the head on top. */
  yaw = 0;
  pitch = 0;
  look = { x: 0, y: 0, tx: 0, ty: 0 };
  pointer: "mouse" | "touch" = "mouse";
  curve: CurvePath<Vector3> | null = null;
  duration = 1;
  elapsed = 0;
  focus: Focus | null = null;
  /** Field of view eased from the first to the second value along the current path. */
  fovPath: [number, number] | null = null;
  fov = FOV;
  /** Heading to turn to once standing still (facing into a room on arrival); any manual turn cancels it. */
  turnTo: number | null = null;
  onDone: (() => void) | null = null;

  constructor(from: Vector3, lookAt: Vector3) {
    this.pos.copy(from);
    const d = lookAt.clone().sub(from).normalize();
    this.yaw = headingOf(d);
    this.pitch = Math.asin(d.y);
  }

  follow(points: Vector3[], seconds: number, opts: { focus?: Focus; fov?: [number, number]; onDone?: () => void } = {}) {
    const pts = [this.pos.clone(), ...points].filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]) > 0.05);
    if (pts.length < 2) {
      opts.onDone?.();
      return;
    }
    this.curve = walkPath(pts, cornerRadius);
    this.duration = Math.max(0.6, seconds);
    this.elapsed = 0;
    this.focus = opts.focus ?? null;
    this.fovPath = opts.fov ?? null;
    this.turnTo = null;
    this.onDone = opts.onDone ?? null;
  }

  get moving() {
    return this.curve !== null;
  }
}

function aim(camera: { lookAt: (v: Vector3) => void; position: Vector3 }, yaw: number, pitch: number) {
  const c = Math.cos(pitch);
  camera.lookAt(new Vector3(camera.position.x + Math.sin(yaw) * c, camera.position.y + Math.sin(pitch), camera.position.z - Math.cos(yaw) * c));
}

const headingOf = (v: Vector3) => Math.atan2(v.x, -v.z);

function Director({ rigRef, phase, onRoom, design, mapDot }: { rigRef: MutableRefObject<Rig>; phase: Phase; onRoom: (i: number) => void; design: PassiveDesign; mapDot: RefObject<SVGGElement> }) {
  const room = useRef(-2);
  const tangent = useMemo(() => new Vector3(), []);
  const toward = useMemo(() => new Vector3(), []);
  const point = useMemo(() => new Vector3(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const rig = rigRef.current;
    const free = phase === "inside" && !rig.moving;
    const { look } = rig;
    if (rig.curve) {
      // Real time, so a slow or throttled frame rate still arrives on time (smoothing uses the clamped dt).
      rig.elapsed += rawDt;
      const t = Math.min(1, rig.elapsed / rig.duration);
      const u = t * t * (3 - 2 * t);
      rig.curve.getPointAt(u, rig.pos);
      rig.curve.getTangentAt(Math.min(u, 0.999), tangent);
      // Face along the path, or towards a focus point, so fly-in and fly-out join the outside view.
      if (rig.focus) {
        const w = rig.focus(u, point);
        if (w > 0) tangent.lerp(toward.subVectors(point, rig.pos).normalize(), w).normalize();
      }
      const flying = phase !== "inside";
      const targetYaw = headingOf(tangent);
      const targetPitch = flying ? Math.asin(MathUtils.clamp(tangent.y, -1, 1)) : 0;
      const k = flying ? 1 : 1 - Math.exp(-dt * 6);
      rig.yaw += (MathUtils.euclideanModulo(targetYaw - rig.yaw + Math.PI, Math.PI * 2) - Math.PI) * k;
      rig.pitch += (targetPitch - rig.pitch) * k;
      if (rig.fovPath) rig.fov = MathUtils.lerp(rig.fovPath[0], rig.fovPath[1], smoothstep(0.35, 0.9, u));
      if (t >= 1) {
        rig.curve = null;
        const done = rig.onDone;
        rig.onDone = null;
        done?.();
      }
    } else if (phase === "inside") {
      rig.pitch += (0 - rig.pitch) * (1 - Math.exp(-dt * 3));
      if (rig.turnTo !== null) {
        const d = MathUtils.euclideanModulo(rig.turnTo - rig.yaw + Math.PI, Math.PI * 2) - Math.PI;
        rig.yaw += d * (1 - Math.exp(-dt * 3));
        if (Math.abs(d) < 0.005) rig.turnTo = null;
      }
    }

    // Head turn follows the cursor; while flying it settles back to straight ahead.
    const k = 1 - Math.exp(-dt * 5);
    const inside = phase === "inside";
    look.x += ((inside ? look.tx : 0) - look.x) * k;
    look.y += ((inside ? look.ty : 0) - look.y) * k;
    if (free && rig.pointer === "mouse" && Math.abs(look.tx) > EDGE) {
      rig.turnTo = null;
      rig.yaw += Math.sign(look.tx) * ((Math.abs(look.tx) - EDGE) / (1 - EDGE)) * EDGE_TURN * dt;
    }

    const camera = state.camera as PerspectiveCamera;
    camera.position.copy(rig.pos);
    if (Math.abs(camera.fov - rig.fov) > 0.01) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }
    const yaw = rig.yaw + look.x * (rig.pointer === "mouse" ? LOOK_YAW : 0);
    const pitch = MathUtils.clamp(rig.pitch + look.y * LOOK_PITCH, -1.2, 1.2);
    aim(camera, yaw, pitch);

    const plan: Pt = [rig.pos.x, -rig.pos.z];
    const now = roomAt(design, plan);
    if (now !== room.current && now >= 0) {
      room.current = now;
      onRoom(now);
    }
    mapDot.current?.setAttribute(
      "transform",
      `translate(${plan[0].toFixed(2)} ${(-plan[1]).toFixed(2)}) rotate(${((yaw * 180) / Math.PI).toFixed(1)})`,
    );
  });
  return null;
}

/** The sun for an indoor view: same light as the page viewer, but the glow hides behind walls. */
function WalkSun({ position, extent }: { position: SunPosition; extent: number }) {
  const daylight = smoothstep(-0.03, 0.12, position.altitude);
  const glow = smoothstep(-0.07, 0.04, position.altitude);
  const warmth = smoothstep(0, 0.55, position.altitude);
  const light = sunVector({ altitude: Math.max(position.altitude, 0.02), azimuth: position.azimuth }, 45);
  const disc = sunVector(position, 90);
  const texture = useMemo(() => radialTexture(GLOW_STOPS), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const sky = new Color("#0d151c").lerp(new Color("#6f97b8"), daylight).lerp(new Color("#c98a5a"), daylight * (1 - warmth) * 0.35);
  return (
    <>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 40, 140]} />
      <ambientLight intensity={0.4 + 0.35 * daylight} />
      <hemisphereLight color="#e8eef2" groundColor="#4a463c" intensity={0.4 + 0.55 * daylight} />
      <directionalLight
        position={light}
        color={new Color("#ffb27a").lerp(new Color("#fff1d8"), warmth)}
        intensity={3 * daylight}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={110}
      />
      {glow > 0 && (
        <group position={disc}>
          <mesh>
            <sphereGeometry args={[2.4, 24, 12]} />
            <meshBasicMaterial color="#fff6e0" toneMapped={false} fog={false} />
          </mesh>
          <sprite scale={[26, 26, 1]}>
            <spriteMaterial
              alphaMap={texture}
              color={new Color("#ff8a3d").lerp(new Color("#ffd27a"), warmth)}
              opacity={0.8 * glow}
              blending={AdditiveBlending}
              depthWrite={false}
              fog={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      )}
    </>
  );
}

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
      <circleGeometry args={[150, 48]} />
      <meshStandardMaterial color="#2c3a32" roughness={1} />
    </mesh>
  );
}

/** Glowing floor rings in the rooms next door; click one (or its label) to walk there. */
function Hotspots({ design, nav, room, onWalk, animate, enabled }: { design: PassiveDesign; nav: Nav; room: number; onWalk: (i: number) => void; animate: boolean; enabled: boolean }) {
  const near = useMemo(() => {
    const out = new Set<number>();
    for (const l of nav.links) {
      if (l.a === room) out.add(l.b);
      if (l.b === room) out.add(l.a);
    }
    return [...out];
  }, [nav, room]);
  const rings = useRef<(MeshBasicMaterial | null)[]>([]);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  /** Whether each spot is in plain sight (not behind a wall), so labels don't show through walls. */
  const seen = useRef<boolean[]>([]);
  const [hover, setHover] = useState(-1);
  useCursor(hover >= 0);
  useFrame(({ clock, camera }) => {
    const pulse = animate ? 0.55 + 0.35 * Math.sin(clock.elapsedTime * 3) : 0.8;
    const from: Pt = [camera.position.x, -camera.position.z];
    near.forEach((i, k) => {
      const [x, y] = nav.spots[i];
      const far = Math.hypot(x - from[0], y - from[1]);
      const visible = viewDepth(design, from, Math.atan2(x - from[0], y - from[1]), far + 1) >= far - 0.15;
      seen.current[k] = visible;
      const m = rings.current[k];
      if (m) m.opacity = i === hover ? 1 : pulse;
      const label = labels.current[k];
      if (label) label.style.visibility = visible ? "visible" : "hidden";
    });
  });
  if (!enabled) return null;
  return (
    <>
      {near.map((i, k) => {
        const [x, y] = nav.spots[i];
        return (
          <group key={i} position={[x, 0.06, -y]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
              <ringGeometry args={[0.3, 0.4, 40]} />
              <meshBasicMaterial
                ref={(m) => {
                  rings.current[k] = m;
                }}
                color="#ffd27a"
                transparent
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              layers={HIT_LAYER}
              onClick={(e) => {
                e.stopPropagation();
                if (seen.current[k]) onWalk(i);
              }}
              onPointerOver={() => seen.current[k] && setHover(i)}
              onPointerOut={() => setHover((h) => (h === i ? -1 : h))}
            >
              <circleGeometry args={[0.65, 24]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            <Html position={[0, 0.55, 0]} center zIndexRange={[4, 0]}>
              <button
                ref={(b) => {
                  labels.current[k] = b;
                }}
                type="button"
                tabIndex={-1}
                onClick={() => onWalk(i)}
                className="whitespace-nowrap rounded-full border border-sun/60 bg-plaster/85 px-2.5 py-1 text-xs font-semibold text-ink shadow hover:bg-sun hover:text-plaster"
              >
                {design.rooms[i].name}
              </button>
            </Html>
          </group>
        );
      })}
    </>
  );
}

function MiniMap({ design, room, onWalk, dot }: { design: PassiveDesign; room: number; onWalk: (i: number) => void; dot: RefObject<SVGGElement> }) {
  const pts = design.rooms.flatMap((r) => r.poly);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 1.2;
  const [x0, x1, y0, y1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  return (
    <svg viewBox={`${x0} ${-y1} ${x1 - x0} ${y1 - y0}`} className="h-full w-full" aria-label="Floor plan: choose a room to walk to">
      {design.rooms.map((r, i) => (
        <polygon
          key={i}
          points={r.poly.map(([x, y]) => `${x},${-y}`).join(" ")}
          role="button"
          tabIndex={0}
          aria-label={`Walk to ${r.name}`}
          aria-current={i === room ? "location" : undefined}
          onClick={() => onWalk(i)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onWalk(i);
            }
          }}
          className={`cursor-pointer stroke-ink-soft outline-none [stroke-width:0.08] hover:fill-shade/40 focus-visible:fill-shade/50 ${
            i === room ? "fill-sun/45" : r.kind === "courtyard" || r.kind === "verandah" ? "fill-transparent" : "fill-shade-soft"
          }`}
        >
          <title>{r.name}</title>
        </polygon>
      ))}
      {design.walls.map((w, i) => (
        <line key={i} x1={w.a[0]} y1={-w.a[1]} x2={w.b[0]} y2={-w.b[1]} stroke="var(--color-ink)" strokeWidth={Math.max(0.12, w.thickness * 0.7)} pointerEvents="none" />
      ))}
      <g ref={dot} pointerEvents="none">
        <path d="M0 0 L-1.4 -3 A3.3 3.3 0 0 1 1.4 -3 Z" fill="var(--color-sun)" opacity={0.45} />
        <circle r={0.45} fill="var(--color-sun)" stroke="var(--color-plaster)" strokeWidth={0.12} />
      </g>
    </svg>
  );
}

const BTN =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-plaster/85 px-4 font-semibold text-ink backdrop-blur hover:border-shade focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade";

export interface WalkthroughProps {
  design: PassiveDesign;
  season: Season;
  hour: number;
  /** Where the page's 3D view sits on screen; the walkthrough grows out of it and shrinks back into it. */
  from: () => DOMRect | null;
  onClose: (state: { season: Season; hour: number }) => void;
}

export default function Walkthrough({ design, season: startSeason, hour: startHour, from, onClose }: WalkthroughProps) {
  const reducedMotion = usePrefersReducedMotion();
  const sliderId = useId();
  const nav = useMemo(() => buildNav(design), [design]);
  const bounds = useMemo(() => planBounds(design), [design]);
  const center = useMemo(() => scene(bounds.center, 1.3), [bounds]);
  // The page viewer's framing, at real scale: from the main side, a little round, looking down at the house.
  const outside = useMemo(() => {
    const r = ((design.mainFacing + 28) * Math.PI) / 180;
    const distance = bounds.house * 3.25;
    const flat = Math.cos(0.6) * distance;
    return new Vector3(center.x + Math.sin(r) * flat, 1.3 + Math.sin(0.6) * distance, center.z - Math.cos(r) * flat);
  }, [design, bounds, center]);
  // Start outside, looking at the house, exactly like the page view. (A fresh Rig per render is cheap; only the first is kept.)
  const rigRef = useRef(new Rig(outside, center));
  const mapDot = useRef<SVGGElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  /** Set once leaving starts, so a fly-in still waiting to start never runs. */
  const leaving = useRef(false);
  const [phase, setPhase] = useState<Phase>("opening");
  const [rect, setRect] = useState(() => from());
  // Without motion (or without a box to grow from) the house opens full screen at once.
  const [expanded, setExpanded] = useState(() => reducedMotion || rect === null);
  const [room, setRoom] = useState(nav.entry?.room ?? 0);
  const [hour, setHour] = useState(startHour);
  const [season, setSeason] = useState<Season>(startSeason);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [hint, setHint] = useState(true);

  const sun = solarPosition(design.climate.latitude, DAY_OF_YEAR[season], hour);
  const sunUp = sun.altitude > 0;

  const entryPath = useMemo(() => {
    if (!nav.entry) return [scene(nav.spots[0], 4), scene(nav.spots[0])];
    const [far, ...rest] = nav.entry.path;
    return [scene(far, 3.2), ...rest.map((p) => scene(p))];
  }, [nav]);

  /**
   * On arrival facing a wall, or on an open verandah or courtyard (where the long view is the garden), turn to
   * the doorway ahead that looks deepest into the next room, so its glowing ring and label are in sight.
   */
  const faceInto = useCallback(() => {
    const rig = rigRef.current;
    const p: Pt = [rig.pos.x, -rig.pos.z];
    const here = roomAt(design, p);
    const open = here >= 0 && (design.rooms[here].kind === "verandah" || design.rooms[here].kind === "courtyard");
    if (!open && viewDepth(design, p, rig.yaw) >= 3) return;
    let best: number | null = null;
    let depth = 0;
    for (const l of nav.links) {
      if (l.a !== here && l.b !== here) continue;
      const [x, y] = l.via[1];
      const heading = Math.atan2(x - p[0], y - p[1]);
      // Not the way you just came in.
      if (Math.abs(MathUtils.euclideanModulo(heading - rig.yaw + Math.PI, Math.PI * 2) - Math.PI) > 2.2) continue;
      const d = viewDepth(design, p, heading);
      if (d > depth) {
        depth = d;
        best = heading;
      }
    }
    rig.turnTo = best ?? bestHeading(design, p);
  }, [design, nav]);

  const flyIn = useCallback(() => {
    // Esc during the opening grow: the house is already closing.
    if (leaving.current) return;
    setPhase("flying-in");
    rigRef.current.follow(entryPath, reducedMotion ? 0.01 : FLY_SECONDS, {
      // From the page's view of the house, turn to face the door on the way down, then look ahead once through it.
      focus: (u, out) => {
        out.lerpVectors(center, entryPath[Math.min(2, entryPath.length - 1)], smoothstep(0, 0.3, u));
        return 1 - smoothstep(0.6, 0.85, u);
      },
      fov: [FOV, INSIDE_FOV],
      onDone: () => {
        faceInto();
        setPhase("inside");
      },
    });
  }, [entryPath, center, reducedMotion, faceInto]);

  // Grow from the page's 3D box to the whole screen, then fly in.
  useEffect(() => {
    exitButton.current?.focus({ preventScroll: true });
    const raf = expanded ? 0 : requestAnimationFrame(() => requestAnimationFrame(() => setExpanded(true)));
    const t = window.setTimeout(flyIn, expanded ? 0 : EXPAND_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
    // Runs once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setHint(false), 7000);
    return () => window.clearTimeout(t);
  }, []);

  // The page underneath stays still while the house is open.
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  /** A walk or exit asked for while already walking waits for this walk to arrive, so no path starts mid-door. */
  const queued = useRef<{ kind: "walk"; room: number } | { kind: "exit" } | null>(null);
  const actions = useRef<{ walkTo: (room: number) => void; exit: () => void }>({ walkTo: () => {}, exit: () => {} });
  const runQueued = useCallback(() => {
    const q = queued.current;
    queued.current = null;
    if (q?.kind === "exit") actions.current.exit();
    else if (q) actions.current.walkTo(q.room);
  }, []);
  const arrive = useCallback(() => {
    faceInto();
    runQueued();
  }, [faceInto, runQueued]);

  const walkTo = useCallback(
    (target: number) => {
      if (phase !== "inside") return;
      const rig = rigRef.current;
      if (rig.moving) {
        queued.current = { kind: "walk", room: target };
        return;
      }
      const current = roomAt(design, [rig.pos.x, -rig.pos.z]);
      const start = current >= 0 ? current : room;
      if (target === start) {
        rig.follow([scene(nav.spots[target])], 0.8, { onDone: arrive });
        return;
      }
      const pts = route(nav, start, target).map((p) => scene(p));
      if (pts.length === 0) return;
      let length = rig.pos.distanceTo(pts[0]);
      for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
      setHint(false);
      rig.follow(pts, reducedMotion ? 0.01 : length / WALK_SPEED, { onDone: arrive });
    },
    [phase, design, room, nav, reducedMotion, arrive],
  );

  const exit = useCallback(() => {
    if (phase === "flying-out" || phase === "closing") return;
    const rig = rigRef.current;
    const current = roomAt(design, [rig.pos.x, -rig.pos.z]);
    // Mid-walk, or already through the front door on the way in: leave once standing still.
    if (rig.moving && (phase === "inside" || current >= 0)) {
      queued.current = { kind: "exit" };
      return;
    }
    leaving.current = true;
    const finish = () => {
      setPhase("closing");
      setRect(from());
      setExpanded(false);
      window.setTimeout(() => onClose({ season, hour }), reducedMotion ? 0 : EXPAND_MS);
    };
    if (reducedMotion) {
      finish();
      return;
    }
    setPhase("flying-out");
    // Still outside on the way in: just fly back up the way we came.
    const back = current < 0 ? [] : nav.entry ? route(nav, current, nav.entry.room).map((p) => scene(p)) : [];
    const out = current < 0 ? [] : [...entryPath].reverse().slice(1);
    rig.follow([...back, ...out, outside], FLY_SECONDS * 0.85, {
      fov: [INSIDE_FOV, FOV],
      focus: (u, p) => {
        p.copy(center);
        return smoothstep(0.5, 0.95, u);
      },
      onDone: finish,
    });
  }, [phase, from, onClose, season, hour, reducedMotion, design, nav, entryPath, outside, center]);

  useEffect(() => {
    actions.current = { walkTo, exit };
  });
  // Something asked for during the fly-in runs once inside.
  useEffect(() => {
    if (phase === "inside") runQueued();
  }, [phase, runQueued]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        exit();
      } else if (phase === "inside" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "INPUT") return;
        e.preventDefault();
        rigRef.current.turnTo = null;
        rigRef.current.yaw += (e.key === "ArrowLeft" ? -1 : 1) * (Math.PI / 8);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exit, phase]);

  // Cursor position turns the head; on touch, dragging turns the body.
  const drag = useRef<{ x: number; y: number } | null>(null);
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const rig = rigRef.current;
    if (e.pointerType === "mouse") {
      rig.pointer = "mouse";
      rig.look.tx = MathUtils.clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1);
      rig.look.ty = MathUtils.clamp(-(((e.clientY - box.top) / box.height) * 2 - 1), -1, 1);
    } else if (drag.current) {
      rig.pointer = "touch";
      rig.turnTo = null;
      rig.yaw -= ((e.clientX - drag.current.x) / box.width) * 2.4;
      rig.look.ty = MathUtils.clamp(rig.look.ty + ((e.clientY - drag.current.y) / box.height) * 2, -1, 1);
      drag.current = { x: e.clientX, y: e.clientY };
    }
  };

  const current = design.rooms[room];
  const style: CSSProperties =
    expanded || !rect
      ? { top: 0, left: 0, width: "100vw", height: "100dvh", borderRadius: 0 }
      : { top: rect.top, left: rect.left, width: rect.width, height: rect.height, borderRadius: 12 };
  const flying = phase === "flying-in" || phase === "flying-out";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inside the ${design.name.toLowerCase()}`}
      data-lenis-prevent
      className="fixed isolate z-[80] overflow-hidden bg-plaster shadow-2xl"
      style={{ ...style, transition: reducedMotion ? "none" : `all ${EXPAND_MS}ms cubic-bezier(0.65, 0, 0.25, 1)` }}
    >
      <div
        className="absolute inset-0 touch-none"
        onPointerMove={onPointerMove}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={(e) => {
          // Over the HUD the view holds still: no edge turning while reaching for a button or the plan.
          if (e.pointerType === "mouse") rigRef.current.look.tx = MathUtils.clamp(rigRef.current.look.tx, -EDGE, EDGE);
        }}
      >
        <Canvas
          shadows="percentage"
          flat
          dpr={[1, 1.5]}
          camera={{ position: outside.toArray(), fov: FOV, near: 0.1, far: 400 }}
          gl={{ antialias: true }}
          // Clicks only test the walk-here spots, not every wall and chair: cheaper, and nothing blocks them.
          onCreated={({ raycaster }) => raycaster.layers.set(HIT_LAYER)}
          aria-hidden="true"
        >
          <WalkSun position={sun} extent={bounds.all + 3} />
          <Ground />
          <HouseModel design={design} view="outside" season={season} flows={[]} highlight={null} animateAir={false} walkable />
          <Furniture design={design} clear={nav.clear} seed={seed} summer={season === "june"} lightsOn={!sunUp} animate={!reducedMotion} />
          <Hotspots design={design} nav={nav} room={room} onWalk={walkTo} animate={!reducedMotion} enabled={phase === "inside"} />
          <Director rigRef={rigRef} phase={phase} onRoom={setRoom} design={design} mapDot={mapDot} />
        </Canvas>
      </div>

      {/* HUD */}
      <div className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-500 ${flying || phase === "opening" || phase === "closing" ? "opacity-0" : "opacity-100"}`}>
        <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-2 sm:left-5 sm:top-5">
          <button ref={exitButton} type="button" onClick={exit} className={BTN}>
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M8 4H4v12h4M13 6l4 4-4 4M17 10H8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Exit the house
          </button>
          <button type="button" onClick={() => setSeed(Math.floor(Math.random() * 1e9))} className={BTN}>
            Move the furniture
          </button>
        </div>

        <div className="pointer-events-auto absolute right-3 top-[4.25rem] w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-line bg-plaster/85 p-3 text-sm text-ink backdrop-blur sm:right-5 sm:top-[4.75rem] lg:top-5">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <label htmlFor={sliderId} className="font-medium">
              Time of day
            </label>
            <output htmlFor={sliderId} className="tabular-nums text-ink-soft">
              {formatHour(hour)}, {SEASON_LABEL[season]}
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
            aria-valuetext={`${formatHour(hour)}, ${SEASON_LABEL[season]}`}
            onChange={(e) => setHour(Number(e.target.value))}
            className="block h-6 w-full cursor-pointer accent-shade"
          />
          <div role="group" aria-label="Day of the year" className="mt-2 inline-flex rounded-full border border-ink/25 p-0.5">
            {(["june", "december"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={season === s}
                onClick={() => setSeason(s)}
                className={`min-h-11 rounded-full px-4 font-medium ${season === s ? "bg-shade text-plaster" : "text-ink hover:bg-ink/10"}`}
              >
                {SEASON_LABEL[s]}
              </button>
            ))}
          </div>
          {/* Phones have no floor plan: pick a room here instead. */}
          <label className="mt-2 flex items-center gap-2 sm:hidden">
            <span className="font-medium">Walk to</span>
            <select
              value={room}
              onChange={(e) => walkTo(Number(e.target.value))}
              className="min-h-11 flex-1 rounded-md border border-line bg-paper px-2 text-ink"
            >
              {design.rooms.map((r, i) => (
                <option key={i} value={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {current && (
          <div aria-live="polite" className="absolute bottom-3 left-3 max-w-[min(26rem,calc(100vw-1.5rem))] rounded-xl border border-line bg-plaster/85 p-4 text-ink backdrop-blur sm:bottom-5 sm:left-5">
            <p className="text-lg font-bold">{current.name}</p>
            <p className="mt-1 text-sm text-ink-soft">{current.why}</p>
          </div>
        )}

        <div className="pointer-events-auto absolute bottom-3 right-3 hidden h-44 w-56 rounded-xl border border-line bg-plaster/85 p-2 backdrop-blur sm:block lg:bottom-5 lg:right-5 lg:h-52 lg:w-64">
          <MiniMap design={design} room={room} onWalk={walkTo} dot={mapDot} />
        </div>

        {hint && phase === "inside" && (
          <p className="absolute left-1/2 top-1/2 -translate-x-1/2 translate-y-16 rounded-full bg-plaster/85 px-4 py-2 text-center text-sm text-ink backdrop-blur">
            {matchMedia("(pointer: coarse)").matches
              ? "Drag to look around. Tap a glowing ring to walk there."
              : "Move the mouse to look around. Click a glowing ring to walk there."}
          </p>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {phase === "inside" ? `You are in the ${current?.name}. Use the floor plan buttons to walk to another room, arrow keys to turn, Escape to leave.` : ""}
      </p>
    </div>,
    document.body,
  );
}
