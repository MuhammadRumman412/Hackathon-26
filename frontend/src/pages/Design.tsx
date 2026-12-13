import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DESIGN_CITIES, designCityName } from "../components/passive/climate";
import { HouseIcon, PlanIcon } from "../components/HouseIcons";
import { DESIGNS } from "../components/passive/designs";
import { PassiveHouse } from "../components/passive/PassiveHouseLazy";
import { PlanSketch } from "../components/passive/PlanSketch";
import type { DesignCity, Reason } from "../components/passive/types";
import { readPlan, writePlan } from "../lib/plan";
import { useTitle } from "../lib/useTitle";
import { STATIONS } from "../lib/vocab";

const PLANNER_CITIES = STATIONS.map((s) => s.city).join(", ").replace(/, ([^,]*)$/, " and $1");

type View = "outside" | "inside";

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

const PART_LABEL: Record<Reason["part"], string> = {
  orientation: "Facing",
  plan: "Room plan",
  windows: "Windows",
  shading: "Shade",
  mass: "Walls",
  roof: "Roof",
  ventilation: "Air",
  landscape: "Garden",
};

/** Passive solar house designs, one per city, from each city's sun and weather. */
export function Design() {
  const [params, setParams] = useSearchParams();
  const city: DesignCity = DESIGN_CITIES.find((c) => c.key === params.get("city"))?.key ?? "LHR";
  const cityName = designCityName(city);
  const view: View = params.get("view") === "inside" ? "inside" : "outside";
  // `walk=1` (from the results page's "Enter the house") opens straight into the walkthrough.
  const walk = params.get("walk") === "1";
  const [highlight, setHighlight] = useState<Reason["part"] | null>(null);
  const design = DESIGNS[city];
  useTitle(`House design for ${cityName}`);
  const c = design.climate;
  // Arriving from a plan: keep it so the family can go back to their numbers.
  const plan = readPlan(params);
  const fromPlan = plan.station !== null && plan.behaviour !== null;

  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
    setHighlight(null);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold text-balance">A house designed for its city's sun</h1>
          <p className="mt-3 text-lg text-ink-soft">
            Passive solar design keeps a house cool in summer and warm in winter by how it is built: which way it
            faces, where the glass and the shade go, thick or light walls, and how air moves through it. Each city
            gets its own design, worked out from its sun angles and a full year of its weather.
          </p>
        </div>
        {fromPlan && (
          <Link to={`/results?${writePlan(plan)}`} className="font-semibold text-shade underline underline-offset-4">
            Back to your plan
          </Link>
        )}
      </div>

      <nav aria-label="City" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {DESIGN_CITIES.map((s) => {
          const d = DESIGNS[s.key];
          const active = s.key === city;
          const q = new URLSearchParams(params);
          q.set("city", s.key);
          return (
            <Link
              key={s.key}
              to={`/design?${q}`}
              replace
              aria-current={active ? "page" : undefined}
              onClick={() => setHighlight(null)}
              className={`flex flex-col gap-2 rounded-xl border p-3 ${active ? "border-shade bg-shade-soft" : "border-line bg-paper hover:border-shade/70"}`}
            >
              <PlanSketch design={d} decorative className="h-16 w-full" />
              <span>
                <span className="block text-xl font-bold [font-variation-settings:'wdth'_120]">{s.city}</span>
                <span className="mt-0.5 block text-sm font-semibold text-shade">{d.name}</span>
                <span className="mt-0.5 block text-xs text-ink-soft">{d.climate.label}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <section aria-labelledby="design-title" className="mt-8 grid gap-8 lg:grid-cols-[1.35fr_1fr]">
        {/* From laptop width the house rides along beside the long list of reasons, so it stays in view while
            each reason lights up its part (and the column under it is never left empty). */}
        <div className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="design-title" className="text-xl font-bold">
              {design.name}, {cityName}
            </h2>
            <div role="group" aria-label="House view" className="inline-flex rounded-lg border border-line bg-paper p-1">
              {(
                [
                  ["outside", "Outside", <HouseIcon key="i" />],
                  ["inside", "Inside", <PlanIcon key="i" />],
                ] as const
              ).map(([v, label, icon]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => go({ view: v === "inside" ? "inside" : null })}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-md px-4 font-semibold ${
                    view === v ? "bg-shade text-paper" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  {icon}
                  {label}
                </button>
              ))}
            </div>
          </div>
          <PassiveHouse
            key={city}
            design={design}
            view={view}
            highlight={highlight}
            className="w-full"
            description={`3D model of the ${design.name.toLowerCase()} for ${cityName}: ${design.idea}`}
            autoEnter={walk}
            onLeave={() => go({ walk: null })}
          />
          <p className="mt-3 text-sm text-ink-soft">
            Drag to turn it. Change the time and day to see where the sun gets in, or enter the house.
          </p>
        </div>

        <div className="space-y-6">
          <div>
            <p className="text-lg">{design.idea}</p>
            <p className="mt-1 text-sm text-ink-soft">
              About {Math.round(design.area)} m² covered, main side facing {COMPASS[Math.round(design.mainFacing / 45) % 8]}.
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
            {(
              [
                ["Hottest month, daytime", `${c.hottestMonthMeanMaxC} °C`],
                ["Coldest month, night", `${c.coldestMonthMeanMinC} °C`],
                ["Summer day-night swing", `${c.summerDailySwingC} °C`],
                ["Summer humidity", `${c.summerHumidityPct}%`],
                ["Summer evening wind", `from the ${COMPASS[Math.round(c.summerWindFrom / 45) % 8]}, ${c.summerWindSpeedMs} m/s`],
                ["Noon sun, June / December", `${c.noonSunJune}° / ${c.noonSunDecember}°`],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="bg-paper p-3">
                <dt className="text-ink-soft">{k}</dt>
                <dd className="mt-0.5 font-semibold">{v}</dd>
              </div>
            ))}
          </dl>

          <div>
            <h3 className="font-bold">Why it's built this way</h3>
            <p className="mt-1 text-sm text-ink-soft">Point at a reason to see that part of the house light up.</p>
            <ul className="mt-3 space-y-2">
              {design.reasons.map((r) => (
                <li key={r.title}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlight(r.part)}
                    onMouseLeave={() => setHighlight(null)}
                    onFocus={() => setHighlight(r.part)}
                    onBlur={() => setHighlight(null)}
                    onClick={() => setHighlight(r.part)}
                    className={`w-full rounded-lg border p-3 text-left ${highlight === r.part ? "border-sun bg-sun-soft" : "border-line bg-paper hover:border-shade/70"}`}
                  >
                    <span className="text-sm font-semibold text-shade">{PART_LABEL[r.part]}</span>
                    <span className="mt-0.5 block font-semibold">{r.title}</span>
                    <span className="mt-1 block text-sm text-ink-soft">{r.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="rooms-title" className="mt-12">
        <h2 id="rooms-title" className="text-2xl font-bold">
          Room by room
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {design.rooms.map((r, i) => (
            <li key={`${r.name}-${i}`} className="rounded-lg border border-line bg-paper p-4">
              <p className="font-semibold">{r.name}</p>
              <p className="mt-1 text-sm text-ink-soft">{r.why}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10 max-w-3xl text-sm text-ink-soft">
        These designs come from passive solar design rules applied to each city's sun angles and its weather
        records ({c.source}). They are a starting point for an architect, not construction drawings. The bills and
        savings on the plan pages come from the whole-house simulation of the standard 120 m² house, which covers{" "}
        {PLANNER_CITIES}.
      </p>
    </div>
  );
}
