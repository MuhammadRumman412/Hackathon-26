// A design's floor plan as a small architect's sketch: real wall thicknesses, glass marked on the walls,
// north up, and the sun-side marked in amber. Drawn straight from the design data, so it always matches the 3D.
import type { PassiveDesign, Pt, RoomKind } from "./types";

const FILL: Record<RoomKind, string> = {
  living: "var(--color-shade-soft)",
  dining: "var(--color-shade-soft)",
  bedroom: "var(--color-shade-soft)",
  kitchen: "var(--color-paper)",
  hall: "var(--color-paper)",
  bath: "var(--color-line)",
  stairs: "var(--color-line)",
  store: "var(--color-line)",
  sunspace: "var(--color-sun-soft)",
  verandah: "transparent",
  courtyard: "transparent",
};

const at = (a: Pt, b: Pt, d: number): Pt => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
};

/** `decorative` hides it from screen readers when the surrounding link or text already names the design. */
export function PlanSketch({ design, className = "", decorative = false }: { design: PassiveDesign; className?: string; decorative?: boolean }) {
  const pts = design.rooms.flatMap((r) => r.poly).concat(design.walls.flatMap((w) => [w.a, w.b]));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = 3;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const sun = (design.mainFacing * Math.PI) / 180;
  // Just outside the plan's bounding box on the sun side, so the marker stays inside the padding.
  const toEdgeX = Math.abs(Math.sin(sun)) > 1e-6 ? (maxX - minX) / 2 / Math.abs(Math.sin(sun)) : Infinity;
  const toEdgeY = Math.abs(Math.cos(sun)) > 1e-6 ? (maxY - minY) / 2 / Math.abs(Math.cos(sun)) : Infinity;
  const reach = Math.min(toEdgeX, toEdgeY) + 1.6;
  // Plan y points north; SVG y points down, so every y is drawn negated.
  const sunX = cx + Math.sin(sun) * reach;
  const sunY = -(cy + Math.cos(sun) * reach);

  return (
    <svg
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `Floor plan of the ${design.name.toLowerCase()}, north at the top, main side facing ${Math.round(design.mainFacing)} degrees.`}
      viewBox={`${minX - pad} ${-maxY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`}
      className={className}
    >
      {design.rooms.map((r, i) => (
        <polygon
          key={i}
          points={r.poly.map(([x, y]) => `${x},${-y}`).join(" ")}
          fill={FILL[r.kind]}
          stroke={r.kind === "courtyard" || r.kind === "verandah" ? "var(--color-ink-soft)" : "none"}
          strokeWidth={0.06}
          strokeDasharray={r.kind === "courtyard" || r.kind === "verandah" ? "0.3 0.25" : undefined}
        />
      ))}
      {design.walls.map((w, i) => (
        <line
          key={i}
          x1={w.a[0]}
          y1={-w.a[1]}
          x2={w.b[0]}
          y2={-w.b[1]}
          stroke="var(--color-ink)"
          strokeWidth={w.exterior ? Math.max(0.2, w.thickness) : 0.1}
          strokeLinecap="square"
        />
      ))}
      {design.walls.flatMap((w, i) =>
        w.openings
          .filter((o) => o.kind !== "door")
          .map((o, j) => {
            const p = at(w.a, w.b, o.at - o.width / 2);
            const q = at(w.a, w.b, o.at + o.width / 2);
            return (
              <line
                key={`${i}-${j}`}
                x1={p[0]}
                y1={-p[1]}
                x2={q[0]}
                y2={-q[1]}
                stroke={o.kind === "jaali" ? "var(--color-sun)" : "var(--color-shade)"}
                strokeWidth={Math.max(0.12, w.thickness * 0.55)}
                strokeDasharray={o.kind === "jaali" ? "0.12 0.1" : undefined}
              />
            );
          }),
      )}
      <circle cx={sunX} cy={sunY} r={0.75} fill="var(--color-sun)" />
      <g transform={`translate(${minX - pad + 1.2} ${-maxY - pad + 1.2})`} fill="var(--color-ink-soft)">
        <path d="M0 -0.9 L0.5 0.6 L0 0.25 L-0.5 0.6 Z" />
        <text y={1.9} fontSize={1} textAnchor="middle" fontWeight={700}>
          N
        </text>
      </g>
    </svg>
  );
}
