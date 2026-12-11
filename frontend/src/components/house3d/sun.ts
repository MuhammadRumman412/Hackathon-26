// Solar position from latitude, day of year and local solar time.
// Standard textbook formulas (Cooper declination + hour angle); no network.

export type Season = "june" | "december";

/** Day of year for the two design days shown in the viewer. */
export const DAY_OF_YEAR: Record<Season, number> = { june: 172, december: 355 };

export const SEASON_LABEL: Record<Season, string> = {
  june: "21 June",
  december: "21 December",
};

const DEG = Math.PI / 180;

export interface SunPosition {
  /** Angle above the horizon, radians (negative = below). */
  altitude: number;
  /** Compass bearing, radians clockwise from north (east = π/2). */
  azimuth: number;
}

/** Solar declination in radians for a day of the year (1-365). */
export function declination(dayOfYear: number): number {
  return 23.45 * DEG * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
}

/**
 * Sun position for a latitude (degrees, north positive), day of year and
 * local solar hour (12 = solar noon).
 */
export function solarPosition(latDeg: number, dayOfYear: number, solarHour: number): SunPosition {
  const lat = latDeg * DEG;
  const dec = declination(dayOfYear);
  const hourAngle = (solarHour - 12) * 15 * DEG;

  const sinAlt =
    Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  // Azimuth measured from south (positive towards west), then shifted to a north bearing.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat),
  );
  const azimuth = (fromSouth + Math.PI + 2 * Math.PI) % (2 * Math.PI);
  return { altitude, azimuth };
}

/**
 * Unit-length direction towards the sun in scene space
 * (north = -Z, east = +X, up = +Y), scaled by `distance`.
 */
export function sunVector(
  { altitude, azimuth }: SunPosition,
  distance = 1,
): [number, number, number] {
  const flat = Math.cos(altitude) * distance;
  return [Math.sin(azimuth) * flat, Math.sin(altitude) * distance, -Math.cos(azimuth) * flat];
}

/** "3 pm", "7:15 am", "12 pm" — rounded to the nearest quarter hour. */
export function formatHour(hour: number): string {
  const quarters = Math.round(hour * 4);
  const h24 = Math.floor(quarters / 4) % 24;
  const minutes = (quarters % 4) * 15;
  const suffix = h24 < 12 ? "am" : "pm";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return minutes === 0 ? `${h12} ${suffix}` : `${h12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}
