import { Component, Suspense, lazy, type ReactNode } from "react";
import type { Season } from "../house3d/sun";
import type { PassiveDesign, Reason } from "./types";

export interface PassiveHouseProps {
  design: PassiveDesign;
  /** "inside" takes the roof off, cuts the walls down and labels the rooms. */
  view: "outside" | "inside";
  /** The design reason being read: its part of the drawing lights up. */
  highlight?: Reason["part"] | null;
  /** Day shown first; defaults to 21 June. */
  defaultSeason?: Season;
  /** Solar hour shown first; defaults to 3 pm. */
  defaultHour?: number;
  /** Sizing of the whole figure (canvas + controls). */
  className?: string;
  /** Shape of the 3D area; defaults to aspect-[16/11]. */
  canvasClassName?: string;
  /** Plain-language text alternative for screen readers. */
  description: string;
}

const PassiveScene = lazy(() => import("./PassiveScene"));

const FILL = "flex aspect-[16/11] w-full items-center justify-center bg-ground p-4 text-center text-sm text-ink-soft";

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

export function PassiveHouse({
  design,
  view,
  highlight = null,
  defaultSeason,
  defaultHour,
  className = "",
  canvasClassName,
  description,
}: PassiveHouseProps) {
  return (
    <figure className={`relative m-0 flex flex-col ${className}`}>
      <WebGLBoundary>
        <Suspense
          fallback={
            <div className={FILL} aria-hidden="true">
              Loading the 3D house…
            </div>
          }
        >
          <PassiveScene
            design={design}
            view={view}
            highlight={highlight}
            defaultSeason={defaultSeason}
            defaultHour={defaultHour}
            canvasClassName={canvasClassName}
          />
        </Suspense>
      </WebGLBoundary>
      <figcaption className="sr-only">{description}</figcaption>
    </figure>
  );
}
