/** Cross-section of a flat-roofed house showing where each upgrade goes. Decorative: no data. */
export function HouseSection() {
  const label = "fill-ink-soft text-[15px] font-medium";
  const leader = "stroke-ink-soft";
  return (
    <svg
      viewBox="0 0 600 420"
      role="img"
      aria-labelledby="house-title house-desc"
      className="h-auto w-full"
    >
      <title id="house-title">Where the upgrades go</title>
      <desc id="house-desc">
        A house cut in half: rooftop solar and a water tank on the flat roof, insulation on the roof and walls, a
        window with a shading overhang that blocks the summer sun, and an inverter AC.
      </desc>
      <defs>
        <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" className="fill-shade-soft" />
          <line x1="0" y1="0" x2="0" y2="7" strokeWidth="2.5" className="stroke-shade" />
        </pattern>
      </defs>

      {/* Sun and the summer ray that the overhang cuts off */}
      <g className="fill-sun stroke-sun">
        <circle cx="64" cy="70" r="24" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <line
            key={a}
            x1={64 + 32 * Math.cos((a * Math.PI) / 180)}
            y1={70 + 32 * Math.sin((a * Math.PI) / 180)}
            x2={64 + 42 * Math.cos((a * Math.PI) / 180)}
            y2={70 + 42 * Math.sin((a * Math.PI) / 180)}
            strokeWidth="4"
            strokeLinecap="round"
          />
        ))}
      </g>
      <line x1="80" y1="92" x2="120" y2="230" strokeWidth="2.5" className="stroke-sun" />
      <line x1="120" y1="230" x2="160" y2="380" strokeWidth="2" strokeDasharray="6 6" className="stroke-sun" />

      {/* Ground */}
      <line x1="10" y1="380" x2="590" y2="380" strokeWidth="2" className="stroke-ink" />

      {/* Roof: parapets, insulation, slab */}
      <rect x="168" y="140" width="10" height="24" className="fill-ink" />
      <rect x="462" y="140" width="10" height="24" className="fill-ink" />
      <rect x="178" y="164" width="284" height="12" fill="url(#hatch)" />
      <rect x="168" y="176" width="304" height="18" className="fill-ink" />

      {/* Walls with insulation outside the brick */}
      <rect x="168" y="194" width="10" height="186" fill="url(#hatch)" />
      <rect x="462" y="194" width="10" height="186" fill="url(#hatch)" />
      <rect x="178" y="194" width="16" height="46" className="fill-ink" />
      <rect x="178" y="300" width="16" height="80" className="fill-ink" />
      <rect x="446" y="194" width="16" height="186" className="fill-ink" />
      <rect x="194" y="194" width="252" height="186" className="fill-paper" />

      {/* Double-glazed window and its overhang */}
      <rect x="168" y="240" width="26" height="60" className="fill-shade-soft" />
      <line x1="178" y1="240" x2="178" y2="300" strokeWidth="2" className="stroke-shade" />
      <line x1="185" y1="240" x2="185" y2="300" strokeWidth="2" className="stroke-shade" />
      <rect x="116" y="226" width="62" height="8" className="fill-ink" />

      {/* Solar panels tilted towards the sun, water tank */}
      <g className="fill-shade stroke-ink" strokeWidth="2">
        <polygon points="214,158 290,120 296,128 220,166" />
        <polygon points="304,158 380,120 386,128 310,166" />
      </g>
      <g className="stroke-ink" strokeWidth="2">
        <line x1="292" y1="126" x2="292" y2="164" />
        <line x1="382" y1="126" x2="382" y2="164" />
      </g>
      <rect x="402" y="116" width="44" height="48" rx="6" strokeWidth="2" className="fill-paper stroke-ink" />
      <line x1="402" y1="132" x2="446" y2="132" strokeWidth="2" className="stroke-ink" />

      {/* Inverter AC: indoor unit, pipe, outdoor unit */}
      <rect x="376" y="208" width="66" height="18" rx="3" strokeWidth="2" className="fill-paper stroke-ink" />
      <path d="M442 222 H 486 V 312" fill="none" strokeWidth="2" className="stroke-ink-soft" />
      <rect x="472" y="312" width="52" height="38" rx="3" strokeWidth="2" className="fill-paper stroke-ink" />
      <circle cx="498" cy="331" r="12" strokeWidth="2" className="fill-none stroke-ink" />

      {/* Labels */}
      <g strokeWidth="1.5">
        <line x1="246" y1="104" x2="252" y2="138" className={leader} />
        <line x1="480" y1="168" x2="464" y2="168" className={leader} />
        <line x1="86" y1="212" x2="114" y2="228" className={leader} />
        <line x1="124" y1="298" x2="170" y2="276" className={leader} />
        <line x1="122" y1="352" x2="166" y2="352" className={leader} />
      </g>
      <text x="200" y="96" className={label}>Rooftop solar</text>
      <text x="484" y="173" className={label}>Roof insulation</text>
      <text x="16" y="200" className={label}>Shading</text>
      <text x="16" y="218" className={label}>overhang</text>
      <text x="16" y="304" className={label}>Better windows</text>
      <text x="16" y="358" className={label}>Wall insulation</text>
      <text x="474" y="370" className={label}>Inverter AC</text>
    </svg>
  );
}
