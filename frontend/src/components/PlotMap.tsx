// Find the plot on Google Maps: search the address or tap the satellite view, then turn the
// house outline until its front edge faces the road. The outline's direction sets the facing.
import { APIProvider, Map, Polygon, Polyline, useMap, useMapsLibrary, type MapMouseEvent } from "@vis.gl/react-google-maps";
import { useEffect, useRef, useState } from "react";
import type { Facing, StationKey } from "../api/types";
import { FACINGS, STATIONS, cityName, facingName } from "../lib/vocab";

type LatLng = google.maps.LatLngLiteral;

const MAPS_KEY: string = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? "";
/** Beyond this distance from every weather station the city's weather year no longer fits the plot. */
const NEAR_KM = 150;
/** The modelled house: 120 m², front 12 m wide and 10 m deep. */
const FRONT_M = 12;
const DEPTH_M = 10;
const M_PER_DEG = 111_320;

declare global {
  interface Window {
    /** Google Maps calls this when the key is rejected (wrong site, API not enabled, billing). */
    gm_authFailure?: () => void;
  }
}

function offset(c: LatLng, east: number, north: number): LatLng {
  return { lat: c.lat + north / M_PER_DEG, lng: c.lng + east / (M_PER_DEG * Math.cos((c.lat * Math.PI) / 180)) };
}

/** Corners, front edge and a "road side" arrow for a house whose front faces `bearing` degrees. */
function outline(c: LatLng, bearing: number) {
  const t = (bearing * Math.PI) / 180;
  const n = [Math.sin(t), Math.cos(t)]; // out of the front wall, as (east, north)
  const r = [Math.cos(t), -Math.sin(t)]; // along the front wall
  const at = (u: number, v: number) => offset(c, u * r[0] + v * n[0], u * r[1] + v * n[1]);
  const w = FRONT_M / 2;
  const d = DEPTH_M / 2;
  return {
    corners: [at(-w, d), at(w, d), at(w, -d), at(-w, -d)],
    front: [at(-w, d), at(w, d)],
    arrow: [at(0, d), at(0, d + 7)],
  };
}

const norm = (deg: number) => ((deg % 360) + 360) % 360;
const snap = (bearing: number): Facing => FACINGS[Math.round(norm(bearing) / 45) % 8].key;
const facingBearing = (f: Facing) => FACINGS.findIndex((x) => x.key === f) * 45;

function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export interface PlotMapProps {
  station: StationKey;
  facing: Facing | null;
  onFacing: (f: Facing) => void;
  onCity: (s: StationKey) => void;
}

export default function PlotMap(props: PlotMapProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    window.gm_authFailure = () => setFailed(true);
    return () => {
      window.gm_authFailure = undefined;
    };
  }, []);

  if (failed) return <MapFailed />;
  return (
    <APIProvider apiKey={MAPS_KEY} region="PK" language="en" onError={() => setFailed(true)}>
      <PlotFinder {...props} />
    </APIProvider>
  );
}

function MapFailed() {
  return (
    <p role="alert" className="mt-6 rounded-md border border-alert/60 bg-paper p-4 text-sm text-ink">
      Google Maps couldn't load right now. Pick the direction on the compass below instead.
    </p>
  );
}

function PlotFinder({ station, facing, onFacing, onCity }: PlotMapProps) {
  const city = STATIONS.find((s) => s.key === station) ?? STATIONS[0];
  const [plot, setPlot] = useState<LatLng | null>(null);
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [angle, setAngle] = useState(() => (facing ? facingBearing(facing) : 0));
  const [moveTo, setMoveTo] = useState<{ at: LatLng; n: number } | null>(null);
  const dragStart = useRef<LatLng | null>(null);
  // The compass below can change the direction too; then the outline follows the compass.
  const bearing = facing && snap(angle) !== facing ? facingBearing(facing) : angle;

  const place = (at: LatLng, name: string | null, fly: boolean) => {
    setPlot(at);
    setPlaceName(name);
    if (fly) setMoveTo((m) => ({ at, n: (m?.n ?? 0) + 1 }));
    if (facing !== snap(bearing)) onFacing(snap(bearing));
  };

  const turn = (next: number) => {
    const b = norm(next);
    setAngle(b);
    if (plot && snap(b) !== facing) onFacing(snap(b));
  };

  const shape = plot ? outline(plot, bearing) : null;
  const near = plot
    ? STATIONS.map((s) => ({ key: s.key, km: distanceKm(plot, { lat: s.lat, lng: s.lon }) })).sort((a, b) => a.km - b.km)[0]
    : null;
  const shown = snap(bearing);

  return (
    <div className="mt-6 grid gap-3 rounded-lg border border-line bg-paper p-4">
      <PlaceSearch lat={city.lat} lng={city.lon} onPlace={(at, name) => place(at, name, true)} />
      <div
        data-lenis-prevent
        className="relative h-[min(26rem,58svh)] overflow-hidden rounded-md border border-line"
        role="region"
        aria-label="Satellite map: tap your plot, then turn the house outline"
      >
        <Map
          defaultCenter={{ lat: city.lat, lng: city.lon }}
          defaultZoom={12}
          defaultTilt={0}
          defaultHeading={0}
          mapTypeId="hybrid"
          gestureHandling="greedy"
          disableDefaultUI
          zoomControl
          clickableIcons={false}
          onClick={(e: MapMouseEvent) => e.detail.latLng && place(e.detail.latLng, null, false)}
        >
          <FlyTo target={moveTo} />
          {shape && plot && (
            <>
              <Polygon
                paths={shape.corners}
                draggable
                strokeColor="#8fb3d1"
                strokeWeight={2}
                fillColor="#8fb3d1"
                fillOpacity={0.3}
                onDragStart={(e) => (dragStart.current = e.latLng?.toJSON() ?? null)}
                onDragEnd={(e) => {
                  const from = dragStart.current;
                  const to = e.latLng?.toJSON();
                  if (from && to) setPlot({ lat: plot.lat + to.lat - from.lat, lng: plot.lng + to.lng - from.lng });
                  dragStart.current = null;
                }}
              />
              <FrontEdge front={shape.front} arrow={shape.arrow} />
            </>
          )}
        </Map>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-2 rounded bg-plaster/85 px-2 py-1 text-xs font-bold text-ink"
        >
          ↑ N
        </span>
        {!plot && (
          <p className="pointer-events-none absolute inset-x-2 bottom-2 rounded bg-plaster/90 px-3 py-2 text-center text-sm text-ink">
            Search your address above, or zoom in and tap your plot.
          </p>
        )}
      </div>

      {plot && near && (
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm">
            <span>
              Turn the house until the <span className="font-semibold text-sun">amber edge</span> faces your road (main door
              side). Drag the outline to move it.
            </span>
            <input
              type="range"
              min={0}
              max={355}
              step={5}
              value={bearing}
              onChange={(e) => turn(Number(e.target.value))}
              aria-valuetext={`Front faces ${facingName(shown)}, ${bearing} degrees`}
              className="w-full accent-[var(--color-shade)]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">
              Front faces <span className="font-bold">{facingName(shown)}</span>{" "}
              <span className="text-ink-soft">({bearing}°{placeName ? `, near ${placeName}` : ""})</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Turn 45° anticlockwise"
                onClick={() => turn(bearing - 45)}
                className="min-h-11 rounded-md border border-line px-4 hover:border-shade"
              >
                ↺ 45°
              </button>
              <button
                type="button"
                aria-label="Turn 45° clockwise"
                onClick={() => turn(bearing + 45)}
                className="min-h-11 rounded-md border border-line px-4 hover:border-shade"
              >
                ↻ 45°
              </button>
            </div>
          </div>
          <NearestNote near={near} station={station} onCity={onCity} />
          <p className="text-xs text-ink-soft">
            The outline is the house we model: 12 × 10 m, about 4.7 marla. The direction snaps to the nearest of 8.
          </p>
        </div>
      )}
    </div>
  );
}

function NearestNote(props: { near: { key: StationKey; km: number }; station: StationKey; onCity: (s: StationKey) => void }) {
  const { near, station } = props;
  const km = Math.round(near.km);
  if (near.km > NEAR_KM) {
    return (
      <p role="status" className="rounded-md border border-alert/60 p-3 text-sm">
        This plot is {km} km from {cityName(near.key)}, the nearest city we have weather for. We only model Islamabad,
        Lahore and Karachi, so bills for this plot would be a rough guide at best.
      </p>
    );
  }
  if (near.key !== station) {
    return (
      <p role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-sun/60 p-3 text-sm">
        This plot is {km} km from {cityName(near.key)}, but the plan uses {cityName(station)}'s weather.
        <button
          type="button"
          onClick={() => props.onCity(near.key)}
          className="rounded-md bg-shade px-3 py-1.5 font-semibold text-paper hover:bg-shade/85"
        >
          Use {cityName(near.key)}
        </button>
      </p>
    );
  }
  return <p className="text-sm text-ink-soft">{km} km from {cityName(near.key)}'s weather station: its hourly weather year fits this plot.</p>;
}

/** Amber front edge with an arrow pointing to the road. Needs the loaded API for the arrow symbol. */
function FrontEdge({ front, arrow }: { front: LatLng[]; arrow: LatLng[] }) {
  const map = useMap();
  if (!map) return null;
  return (
    <>
      <Polyline path={front} strokeColor="#e2b45a" strokeWeight={6} clickable={false} />
      <Polyline
        path={arrow}
        strokeColor="#e2b45a"
        strokeWeight={3}
        clickable={false}
        icons={[{ icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 3, fillOpacity: 1 }, offset: "100%" }]}
      />
    </>
  );
}

/** Moves the camera to a searched place, close enough to see the plot. */
function FlyTo({ target }: { target: { at: LatLng; n: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target.at);
    map.setZoom(19);
  }, [map, target]);
  return null;
}

/** Google Places address search, limited to Pakistan and biased to the chosen city. */
function PlaceSearch(props: { lat: number; lng: number; onPlace: (at: LatLng, name: string | null) => void }) {
  const { lat, lng } = props;
  const places = useMapsLibrary("places");
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(props.onPlace);
  const [error, setError] = useState(false);
  useEffect(() => {
    handler.current = props.onPlace;
  });

  useEffect(() => {
    const host = box.current;
    if (!places || !host) return;
    const el = new places.PlaceAutocompleteElement({
      includedRegionCodes: ["pk"],
      locationBias: { center: { lat, lng }, radius: 50_000 },
    });
    el.style.colorScheme = "dark";
    el.style.width = "100%";
    el.setAttribute("placeholder", "Search your street, block or society");
    const onSelect = async (e: Event) => {
      setError(false);
      try {
        const place = (e as google.maps.places.PlacePredictionSelectEvent).placePrediction.toPlace();
        await place.fetchFields({ fields: ["location", "displayName"] });
        if (place.location) handler.current(place.location.toJSON(), place.displayName ?? null);
        else setError(true);
      } catch {
        setError(true);
      }
    };
    el.addEventListener("gmp-select", onSelect);
    host.append(el);
    return () => {
      el.removeEventListener("gmp-select", onSelect);
      el.remove();
    };
  }, [places, lat, lng]);

  return (
    <div>
      <div ref={box} aria-label="Search for your plot's address" />
      {error && <p role="alert" className="mt-1 text-sm text-alert">Couldn't find that place. Try tapping your plot on the map.</p>}
    </div>
  );
}
