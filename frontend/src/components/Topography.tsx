import "./Topography.css";

const contours = Array.from({ length: 24 }, (_, index) => {
  const base = 130 + index * 34;
  const points = Array.from({ length: 13 }, (_, step) => {
    const x = step * 120;
    const wave = Math.sin(step * 0.72 + index * 0.31) * 25
      + Math.cos(step * 0.37 - index * 0.18) * 17;
    const y = base + wave + Math.sin(index * 0.2) * 16;
    return [x, y] as const;
  });
  const d = points.map(([x, y], point) => {
    if (point === 0) return `M ${x} ${y}`;
    const [px, py] = points[point - 1];
    const mid = (px + x) / 2;
    return `C ${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
  }).join(" ");
  return { d, index };
});

export function Topography() {
  return (
    <div className="topography-background" aria-hidden="true">
      <svg viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="topography-fade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity=".9" />
            <stop offset="55%" stopColor="white" stopOpacity=".55" />
            <stop offset="100%" stopColor="white" stopOpacity=".12" />
          </linearGradient>
          <mask id="topography-mask">
            <rect width="1440" height="1000" fill="url(#topography-fade)" />
          </mask>
        </defs>
        <g mask="url(#topography-mask)" fill="none" stroke="currentColor">
          {contours.map(({ d, index }) => (
            <path
              key={index}
              d={d}
              strokeWidth={index % 5 === 0 ? 1.45 : 0.9}
              opacity={index % 5 === 0 ? 0.2 : 0.11}
            />
          ))}
        </g>
        <g fill="none" stroke="#f0b429" strokeWidth="1.2" opacity=".13">
          <path d="M 850 100 C 1000 30, 1170 70, 1320 10 S 1510 30, 1600 100" />
          <path d="M 830 125 C 1000 55, 1170 95, 1320 35 S 1510 55, 1600 125" />
          <path d="M 810 150 C 1000 80, 1170 120, 1320 60 S 1510 80, 1600 150" />
        </g>
      </svg>
    </div>
  );
}
