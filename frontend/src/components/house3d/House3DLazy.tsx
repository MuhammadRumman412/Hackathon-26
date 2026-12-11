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

export interface House3DProps {
  options: HouseOptions;
  /** City latitude in degrees, e.g. Lahore 31.522. */
  lat: number;
  /** Animate the time of day. Ignored under prefers-reduced-motion. */
  autoPlay?: boolean;
  /** Sizing from the parent; the viewer fills this box. */
  className?: string;
  /** Plain-language text alternative for screen readers. */
  description: string;
}

const HouseScene = lazy(() => import("./HouseScene"));

const FILL = "flex h-full min-h-[280px] w-full flex-1 items-center justify-center bg-[#dfe5d8] p-4 text-center text-sm text-[#4a5468]";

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

export function House3D({ options, lat, autoPlay = false, className = "", description }: House3DProps) {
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
          <HouseScene options={options} lat={lat} autoPlay={autoPlay} />
        </Suspense>
      </WebGLBoundary>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
