// Reading a catalogue design. Keys look like "NW-15-50-75": facing, window %, insulation mm, overhang cm,
// optionally followed by "-INV" (inverter ACs) and "-PV3" / "-PV5" / "-PV8" (kW of rooftop solar).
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

/** The equipment part of a key: inverter ACs or not, and kW of rooftop solar (0 for none). */
export function equipmentFromKey(key: string): { inverter: boolean; kwp: number } {
  const extras = key.split("-").slice(4);
  const pv = extras.find((p) => p.startsWith("PV"));
  return { inverter: extras.includes("INV"), kwp: pv ? Number(pv.slice(2)) || 0 : 0 };
}

export const isInsulated = (o: DesignOptions) => o.roof !== "uninsulated" || o.wall !== "uninsulated";
export const hasOverhang = (o: DesignOptions) => o.overhang !== "none";

/** One line a family can read: "Faces north-west, small windows, insulated, overhangs, inverter ACs, 5 kW solar". */
export function designSummary(key: string): string {
  const o = optionsFromKey(key);
  const { inverter, kwp } = equipmentFromKey(key);
  return [
    `Faces ${facingName(o.orientation).toLowerCase()}`,
    (windowSize(o.wwr)?.name ?? `${Math.round(o.wwr * 100)}% windows`).toLowerCase(),
    isInsulated(o) ? "insulated" : "no insulation",
    hasOverhang(o) ? "overhangs" : "no overhangs",
    ...(inverter ? ["inverter ACs"] : []),
    ...(kwp > 0 ? [`${kwp} kW solar`] : []),
  ].join(", ");
}

/** Changes from one design to another, in plain words. */
export function designChanges(fromKey: string, toKey: string): string[] {
  const from = optionsFromKey(fromKey);
  const to = optionsFromKey(toKey);
  const a = equipmentFromKey(fromKey);
  const b = equipmentFromKey(toKey);
  const changes: string[] = [];
  if (from.orientation !== to.orientation) changes.push(`Faces ${facingName(to.orientation).toLowerCase()}`);
  if (from.wwr !== to.wwr) changes.push(windowSize(to.wwr)?.name ?? `${Math.round(to.wwr * 100)}% windows`);
  if (isInsulated(from) !== isInsulated(to)) changes.push(isInsulated(to) ? "Adds insulation" : "Drops insulation");
  if (hasOverhang(from) !== hasOverhang(to)) changes.push(hasOverhang(to) ? "Adds overhangs" : "Drops overhangs");
  if (a.inverter !== b.inverter) changes.push(b.inverter ? "Adds inverter ACs" : "Drops inverter ACs");
  if (a.kwp !== b.kwp) {
    changes.push(b.kwp === 0 ? "Drops solar" : a.kwp === 0 ? `Adds ${b.kwp} kW solar` : `${b.kwp} kW solar instead of ${a.kwp} kW`);
  }
  return changes;
}

/** "Faces north" → "faces north", keeping "ACs" and "kW" as they are. */
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The changes as one run for the middle of a sentence: "adds inverter ACs, adds 5 kW solar". */
export const changesText = (fromKey: string, toKey: string) => designChanges(fromKey, toKey).map(lowerFirst).join(", ");
