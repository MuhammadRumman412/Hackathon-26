import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { AdditiveBlending, Color, Vector3 } from "three";
import type { HouseOptions } from "./House3DLazy";
import { Compass, GROUND_RADIUS } from "./Compass";
import { HouseModel } from "./HouseModel";
import { roomLayout } from "./layout";
import { COLORS } from "./palette";
import { radialTexture } from "./radial";
import { Rooms } from "./Rooms";
import {
  DAY_OF_YEAR,
  SEASON_LABEL,
  formatHour,
  solarPosition,
  sunVector,
  type Season,
  type SunPosition,
} from "./sun";

const ORIENTATION_AZIMUTH: Record<HouseOptions["orientation"], number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

const MIN_HOUR = 6;
const MAX_HOUR = 19;
const PLAY_FROM = 7;
const PLAY_TO = 18;
const LOOP_MS = 12_000;
const SUN_DRAW_DISTANCE = 12;
const LIGHT_DISTANCE = 30;
const TARGET: [number, number, number] = [0, 2.2, 0];
const CAMERA_POSITION: [number, number, number] = [14.6, 18.1, 20.8];

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const INSULATED = /mm insulation/i;

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Low sun burns orange, high sun warm white; the light on the house follows the same shift.
const GLOW_LOW = new Color("#ff8a3d");
const GLOW_HIGH = new Color("#ffd27a");
const LIGHT_LOW = new Color("#ffb27a");
const LIGHT_HIGH = new Color("#fff1d8");
const SUN_CORE = "#fff6e0";
// Soft falloff with no visible edge; the outer layers reuse it at larger sizes.
const GLOW_STOPS: [number, number][] = [
  [0, 1],
  [0.12, 0.78],
  [0.28, 0.42],
  [0.5, 0.15],
  [0.75, 0.04],
  [1, 0],
];
// Additive glow layers, in world units: a tight corona, a halo, and a faint wash that lights the sky.
const GLOW_LAYERS = [
  { size: 6, opacity: 1 },
  { size: 18, opacity: 0.85 },
  { size: 40, opacity: 0.35 },
] as const;

function Sun({ position }: { position: SunPosition }) {
  // 0 below the horizon, 1 once the sun is ~7° up.
  const daylight = smoothstep(-0.03, 0.12, position.altitude);
  // The glow lingers a little past sunset, like the sky does.
  const glow = smoothstep(-0.07, 0.04, position.altitude);
  const warmth = smoothstep(0, 0.55, position.altitude);
  const light = sunVector(
    { altitude: Math.max(position.altitude, 0.02), azimuth: position.azimuth },
    LIGHT_DISTANCE,
  );
  const disc = sunVector(position, SUN_DRAW_DISTANCE);
  const shadowExtent = GROUND_RADIUS;
  const glowTexture = useMemo(() => radialTexture(GLOW_STOPS), []);
  useEffect(() => () => glowTexture.dispose(), [glowTexture]);
  const glowColor = new Color().lerpColors(GLOW_LOW, GLOW_HIGH, warmth);

  return (
    <>
      <ambientLight intensity={0.7 + 0.3 * daylight} />
      <hemisphereLight color="#ffffff" groundColor={COLORS.ground} intensity={0.6 + 0.5 * daylight} />
      <directionalLight
        position={light}
        color={new Color().lerpColors(LIGHT_LOW, LIGHT_HIGH, warmth)}
        intensity={2.6 * daylight}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={1}
        shadow-camera-far={LIGHT_DISTANCE * 2}
      />
      {glow > 0 && (
        <group position={disc}>
          <mesh>
            <sphereGeometry args={[0.62, 32, 16]} />
            <meshBasicMaterial color={SUN_CORE} toneMapped={false} />
          </mesh>
          {/* Drawn over everything, like light scattering in the eye, so the sun blooms past
              the roof edge instead of being clipped by it. */}
          {GLOW_LAYERS.map(({ size, opacity }, i) => (
            <sprite key={size} scale={[size, size, 1]} renderOrder={10 - i}>
              <spriteMaterial
                alphaMap={glowTexture}
                color={glowColor}
                opacity={opacity * glow}
                blending={AdditiveBlending}
                depthWrite={false}
                depthTest={false}
                toneMapped={false}
              />
            </sprite>
          ))}
        </group>
      )}
    </>
  );
}

function SunPath({ lat, dayOfYear }: { lat: number; dayOfYear: number }) {
  const points = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let h = 3; h <= 21; h += 0.2) {
      const p = solarPosition(lat, dayOfYear, h);
      if (p.altitude >= 0) out.push(sunVector(p, SUN_DRAW_DISTANCE));
    }
    return out;
  }, [lat, dayOfYear]);
  if (points.length < 2) return null;
  return <Line points={points} color={COLORS.sun} lineWidth={1.5} transparent opacity={0.6} />;
}

/**
 * Let one-finger vertical swipes scroll the page (horizontal swipes still orbit),
 * and step the camera back on narrow canvases so the whole house stays in view.
 */
function ViewportTweaks() {
  const connected = useThree((s) => s.events.connected as HTMLElement | undefined);
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    connected?.style.setProperty("touch-action", "pan-y");
  }, [connected]);

  useEffect(() => {
    const base = Math.hypot(...CAMERA_POSITION.map((v, i) => v - TARGET[i]));
    const distance = base * Math.max(1, 1.3 / aspect);
    const offset = camera.position.clone().sub(new Vector3(...TARGET));
    offset.setLength(distance);
    camera.position.set(TARGET[0] + offset.x, TARGET[1] + offset.y, TARGET[2] + offset.z);
    invalidate();
  }, [aspect, camera, invalidate]);

  return null;
}

export default function HouseScene({
  options,
  lat,
  autoPlay = false,
  rooms = false,
  canvasClassName = "",
}: {
  options: HouseOptions;
  lat: number;
  autoPlay?: boolean;
  rooms?: boolean;
  canvasClassName?: string;
}) {
  const sliderId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const [hour, setHour] = useState(15);
  const [season, setSeason] = useState<Season>("june");
  const [playing, setPlaying] = useState(true);
  const animating = autoPlay && playing && !reducedMotion;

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

  const dayOfYear = DAY_OF_YEAR[season];
  const sun = solarPosition(lat, dayOfYear, hour);
  const timeText = `${formatHour(hour)}, ${SEASON_LABEL[season]}`;
  const stop = () => setPlaying(false);
  const [view, setView] = useState<"outside" | "rooms">("outside");
  const frontBearing = ORIENTATION_AZIMUTH[options.orientation];
  const layout = useMemo(() => roomLayout(frontBearing, lat), [frontBearing, lat]);

  const overhangDepth =
    options.overhang.trim().toLowerCase() === "none" ? null : parseFloat(options.overhang) || 0.75;

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      <div className={`relative min-h-[180px] flex-1 ${canvasClassName}`} aria-hidden="true">
        {/* Edges fade into the page so the ground and the sun's glow never end in a hard cut. */}
        {/* data-lenis-prevent-wheel: the wheel zooms the house here instead of also scrolling the page. */}
        <div className="fade-edges absolute inset-0" data-lenis-prevent-wheel>
          <Canvas
            shadows="percentage"
            flat
            frameloop="demand"
            dpr={[1, 2]}
            camera={{ position: CAMERA_POSITION, fov: 38, near: 0.5, far: 200 }}
            gl={{ antialias: true, alpha: true }}
          >
            <Sun position={sun} />
            <SunPath lat={lat} dayOfYear={dayOfYear} />
            <Compass />
            <HouseModel
              frontAzimuth={(frontBearing * Math.PI) / 180}
              wwr={options.wwr}
              overhangDepth={overhangDepth}
              wallInsulated={INSULATED.test(options.wall)}
              roofInsulated={INSULATED.test(options.roof)}
              cutaway={view === "rooms"}
            >
              {view === "rooms" && <Rooms layout={layout} sun={sun} />}
            </HouseModel>
            <OrbitControls
              makeDefault
              target={TARGET}
              enableDamping
              enablePan={false}
              minDistance={14}
              maxDistance={60}
              minPolarAngle={0.15}
              maxPolarAngle={Math.PI / 2 - 0.08}
            />
            <ViewportTweaks />
          </Canvas>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-3 py-3 text-sm text-ink">
        <div className="min-w-[13rem] flex-1">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <label htmlFor={sliderId} className="font-medium">
              Time of day
            </label>
            <output htmlFor={sliderId} aria-live="off" className="tabular-nums text-ink-soft">
              {timeText}
              {sun.altitude < 0 && " (sun down)"}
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
          {rooms && (
            <div role="group" aria-label="What to show" className="inline-flex rounded-full border border-ink/25 p-0.5">
              {(["outside", "rooms"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-full px-3 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade ${
                    view === v ? "bg-shade text-plaster" : "text-ink hover:bg-ink/10"
                  }`}
                >
                  {v === "outside" ? "Outside" : "Rooms inside"}
                </button>
              ))}
            </div>
          )}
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
                className={`rounded-full px-3 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade ${
                  season === s ? "bg-shade text-plaster" : "text-ink hover:bg-ink/10"
                }`}
              >
                {s === "june" ? "June 21" : "December 21"}
              </button>
            ))}
          </div>
          {autoPlay && !reducedMotion && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="rounded-full border border-ink/25 px-3 py-1 font-medium hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shade"
            >
              {playing ? "Pause sun" : "Play sun"}
            </button>
          )}
        </div>
      </div>
      {view === "rooms" && (
        <div className="px-3 pb-3 text-sm">
          <p className="text-ink-soft">
            Rooms are placed from the sun's path over this house on 21 June. Rooms with ☀ get direct sun at the time
            shown. This is a layout guide from design rules; the bills come from the whole-house simulation.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {layout.reasons.map((r) => (
              <li key={r.kind}>{r.text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
