import { Component, Suspense, lazy, type ReactNode } from "react";

export interface HouseOptions {
  /** The compass direction the FRONT of the house faces. */
  orientation: "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
  /** Window-to-wall ratio: 0.15, 0.25 or 0.4. */
  wwr: number;
  /** "0.75 m" or "none". */
  overhang: string;
  /** "50 mm insulation" or "uninsulated". */
  wall: string;
  /** "50 mm insulation" or "uninsulated". */
  roof: string;
}

/** What the 3D viewer shows: the outside of the house, or the room plan with the roof off. */
export type HouseView = "outside" | "rooms";

export interface House3DProps {
  options: HouseOptions;
  /** City latitude in degrees, e.g. Lahore 31.522. */
  lat: number;
  /** kW of rooftop solar to draw on the roof; 0 or left out for none. Hidden in the rooms view. */
  solarKwp?: number;
  /** Animate the time of day. Ignored under prefers-reduced-motion. */
  autoPlay?: boolean;
  /** "rooms" takes the roof off and shows the room plan laid out from the sun's path. */
  view?: HouseView;
  /** Sizing from the parent; the viewer fills this box. */
  className?: string;
  /** Shape of the 3D area itself, for viewers whose box grows with the text below it. */
  canvasClassName?: string;
  /** Plain-language text alternative for screen readers. */
  description: string;
}

const HouseScene = lazy(() => import("./HouseScene"));

const FILL = "flex h-full min-h-[280px] w-full flex-1 items-center justify-center bg-ground p-4 text-center text-sm text-ink-soft";

class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <p className={FILL}>The 3D view needs WebGL, which this browser has turned off.</p>;
    }
    return this.props.children;
  }
}

export function House3D({
  options,
  lat,
  solarKwp = 0,
  autoPlay = false,
  view = "outside",
  className = "",
  canvasClassName,
  description,
}: House3DProps) {
  return (
    <figure className={`relative m-0 flex flex-col ${className}`}>
      <WebGLBoundary>
        <Suspense
          fallback={
            <div className={FILL} aria-hidden="true">
              Loading the 3D house
            </div>
          }
        >
          <HouseScene options={options} lat={lat} solarKwp={solarKwp} autoPlay={autoPlay} view={view} canvasClassName={canvasClassName} />
        </Suspense>
      </WebGLBoundary>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
