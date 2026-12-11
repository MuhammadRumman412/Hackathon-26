// Reading a catalogue design. Keys look like "NW-15-50-75": facing, window %, insulation mm, overhang cm.
import type { DesignOptions, Facing } from "../api/types";
import { facingName, windowSize } from "./vocab";

export function optionsFromKey(key: string): DesignOptions {
  const [facing, window, thickness, depth] = key.split("-");
  const layer = thickness === "50" ? "50 mm insulation" : "uninsulated";
  return {
    orientation: facing as Facing,
    wwr: Number(window) / 100,
    wall: layer,
    roof: layer,
    glazing: "single clear",
    overhang: depth === "75" ? "0.75 m" : "none",
  };
}

export const isInsulated = (o: DesignOptions) => o.roof !== "uninsulated" || o.wall !== "uninsulated";
export const hasOverhang = (o: DesignOptions) => o.overhang !== "none";

/** One line a family can read: "Faces north-west, small windows, insulated, overhangs". */
export function designSummary(o: DesignOptions): string {
  return [
    `Faces ${facingName(o.orientation).toLowerCase()}`,
    (windowSize(o.wwr)?.name ?? `${Math.round(o.wwr * 100)}% windows`).toLowerCase(),
    isInsulated(o) ? "insulated" : "no insulation",
    hasOverhang(o) ? "overhangs" : "no overhangs",
  ].join(", ");
}

/** Changes from one design to another, in plain words. */
export function designChanges(from: DesignOptions, to: DesignOptions): string[] {
  const changes: string[] = [];
  if (from.orientation !== to.orientation) changes.push(`Faces ${facingName(to.orientation).toLowerCase()}`);
  if (from.wwr !== to.wwr) changes.push(windowSize(to.wwr)?.name ?? `${Math.round(to.wwr * 100)}% windows`);
  if (isInsulated(from) !== isInsulated(to)) changes.push(isInsulated(to) ? "Adds insulation" : "Drops insulation");
  if (hasOverhang(from) !== hasOverhang(to)) changes.push(hasOverhang(to) ? "Adds overhangs" : "Drops overhangs");
  return changes;
}
