import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { compareCities, getMeta, pareto } from "../api/client";
import { GeminiSpark } from "../components/Gemini";
import { House3D } from "../components/house3d/House3DLazy";
import { HouseIcon, PlanIcon } from "../components/HouseIcons";
import { Label } from "../components/Label";
import { CityTiles, DesignGrid, FitScatter, SunDay } from "../components/LandingVisuals";
import { DESIGN_CITIES } from "../components/passive/climate";
import { DESIGNS } from "../components/passive/designs";
import { PlanSketch } from "../components/passive/PlanSketch";
import { designSummary, lowerFirst } from "../lib/design";
import { formatPkr } from "../lib/format";
import { useTitle } from "../lib/useTitle";
import { station, weatherLabel } from "../lib/vocab";

const SHOWCASE = { behaviour: "B1", budget_pkr: 500_000 } as const;
const LAHORE = { ...SHOWCASE, station: "LHR" } as const;
// Shown while the live plan loads: the house before any upgrade.
const PLAIN_HOUSE = { orientation: "S", wwr: 0.25, overhang: "none", wall: "uninsulated", roof: "uninsulated" } as const;

export function Landing() {
  useTitle(null);
  const cities = useQuery({ queryKey: ["compare", SHOWCASE], queryFn: () => compareCities(SHOWCASE), retry: 1 });
  const designs = useQuery({ queryKey: ["pareto", LAHORE], queryFn: () => pareto(LAHORE), retry: 1 });
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const lahore = cities.data?.plans.find((p) => p.inputs.station === "LHR");
  const weather = meta.data?.weather;

  return (
    <>
      {/* From tablet up the hero fills exactly the window under the 4rem header; the house takes the larger
          share and scales with the window height. Phones get the text and button first, the house below. */}
      <section className="mx-auto grid max-w-6xl content-center items-center gap-x-8 gap-y-[clamp(1rem,3svh,2rem)] px-5 py-[clamp(1.25rem,4svh,3rem)] md:min-h-[calc(100svh-4rem)] md:grid-cols-[0.85fr_1.35fr]">
        {/* A plaster halo keeps the copy readable over the moving contours. */}
        <div className="relative isolate space-y-[clamp(0.9rem,3svh,1.75rem)] before:absolute before:-inset-x-10 before:-inset-y-12 before:-z-10 before:rounded-[45%] before:bg-plaster/85 before:blur-2xl">
          <h1 className="text-[clamp(2.25rem,min(6vw,8svh),4rem)] font-extrabold leading-[1.02]">
            Where should your next rupee go?
          </h1>
          <p className="max-w-[34ch] text-lg leading-relaxed text-ink-soft">
            Tell us your city, house and budget. See the upgrades that cut your bill the most.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to="/plan" className="rounded-md bg-shade px-5 py-3 text-lg font-semibold text-paper hover:bg-shade/85">
              Plan my upgrades
            </Link>
            <Link to="/chat" className="inline-flex items-center gap-2 font-semibold text-shade underline underline-offset-4">
              <GeminiSpark className="size-4" />
              Ask Gemini, in English or Urdu
            </Link>
            <Link to="/design" className="inline-flex items-center gap-2 font-semibold text-shade underline underline-offset-4">
              <HouseIcon className="size-4" />
              See a house designed for your city
            </Link>
          </div>
        </div>
        <div>
          <House3D
            options={lahore?.recommended.options ?? PLAIN_HOUSE}
            lat={station("LHR").lat}
            autoPlay
            className="h-80 w-full md:h-[min(64svh,38rem)]"
            description="A 3D model of a single-storey house with a flat roof. The sun moves across the sky and the shading overhangs keep it off the windows."
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
            <p className="line-clamp-2 min-w-[16rem] flex-1 text-ink-soft">
              {lahore
                ? `Lahore's best house for ${formatPkr(SHOWCASE.budget_pkr)}: ${lowerFirst(designSummary(lahore.recommended.design_key))}. Drag to turn it.`
                : "Drag to turn the house."}
            </p>
            <Link
              to={`/design?city=${LAHORE.station}`}
              className="inline-flex items-center gap-1.5 font-semibold text-shade underline underline-offset-4"
            >
              <PlanIcon className="size-4" />
              See Lahore's passive solar design
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="designs-title" className="mx-auto max-w-6xl px-5 pt-16">
        <h2 id="designs-title" className="text-3xl font-bold text-balance">
          A house designed for each city's sun
        </h2>
        <p className="mt-2 max-w-2xl text-ink-soft">
          Before any upgrade: how to build so the house stays cool, and warm in winter, by itself. Each design comes
          from its city's sun angles and a full year of its weather. Open one to walk through it in 3D, inside and out.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {DESIGN_CITIES.map((s) => {
            const d = DESIGNS[s.key];
            return (
              <li key={s.key}>
                <Link
                  to={`/design?city=${s.key}`}
                  className="group flex h-full flex-col rounded-2xl border border-line bg-paper/80 p-4 backdrop-blur-sm hover:border-shade"
                >
                  <PlanSketch design={d} decorative className="h-32 w-full" />
                  <span className="mt-3 text-xl font-bold [font-variation-settings:'wdth'_118]">{s.city}</span>
                  <span className="text-sm font-semibold text-shade">{d.name}</span>
                  <span className="mt-2 text-sm text-ink-soft">{d.idea}</span>
                  <span className="mt-auto pt-4 text-sm font-semibold text-shade underline underline-offset-4 group-hover:text-ink">
                    See it inside and out
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-bold">{formatPkr(SHOWCASE.budget_pkr)}, three cities</h2>
        <p className="mt-2 text-ink-soft">
          A new house cooled in the evenings and at night. <Label kind="SIMULATED" /> <Label kind="ASSUMPTION" />
        </p>
        <div className="mt-8">
          {cities.data && <CityTiles plans={cities.data.plans} />}
          {cities.isPending && (
            <div className="grid gap-4 md:grid-cols-3" aria-busy="true" aria-label="Loading the city comparison">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-2xl bg-line/50" />
              ))}
            </div>
          )}
          {cities.isError && (
            <p role="alert" className="rounded-md border border-alert p-4 text-alert">
              {cities.error.message}
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="text-3xl font-bold">How a plan is made</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          <Step n={1} title="A year of real weather" caption={weather ? weatherLabel(weather) : "Google Earth Engine (ERA5-Land)"}>
            <p className="figure text-4xl text-sun">8,760 hours</p>
            <div className="mt-4">
              <SunDay />
            </div>
            <p className="mt-1 text-xs text-ink-soft">The sun's height on 21 June in Lahore, hour by hour.</p>
          </Step>
          <Step n={2} title="96 houses, every combination" caption="8 directions, 3 window sizes, insulation, overhangs">
            <DesignGrid chosenKey={lahore?.recommended.design_key} />
            <Legend />
          </Step>
          <Step n={3} title="The best one for your money" caption="Google OR-Tools picks the lowest bill inside your budget">
            {designs.data?.designs && lahore ? (
              <FitScatter
                designs={designs.data.designs}
                tariff={lahore.inputs.tariff_pkr_per_kwh}
                budget={SHOWCASE.budget_pkr}
                chosenKey={lahore.recommended.design_key}
              />
            ) : (
              <div className="aspect-[8/5] animate-pulse rounded-lg bg-line/40" aria-hidden="true" />
            )}
            <p className="mt-1 text-xs text-ink-soft">
              Lahore's 96 houses by upgrade cost and monthly bill. Houses that differ only in direction overlap.
            </p>
          </Step>
        </ol>
      </section>

      <section className="border-t border-line bg-paper/70 backdrop-blur-sm">
        <div className="mx-auto grid max-w-6xl gap-x-10 gap-y-4 px-5 py-8 md:grid-cols-3">
          <p className="text-sm text-ink-soft">
            <Label kind="SIMULATED" /> from the energy model, not your bill.
          </p>
          <p className="text-sm text-ink-soft">
            <Label kind="ASSUMPTION" /> a price we assumed until a supplier quotes it.
          </p>
          <p className="text-sm text-ink-soft">
            <Label kind="BENCHMARK" /> an EnergyPlus cross-check, once those runs are in.
          </p>
        </div>
      </section>
    </>
  );
}

function Step({ n, title, caption, children }: { n: number; title: string; caption: string; children: ReactNode }) {
  return (
    <li className="flex flex-col rounded-2xl border border-line bg-paper/80 p-6 backdrop-blur-sm">
      <div className="flex items-baseline gap-3">
        <span className="figure text-2xl text-shade">{n}</span>
        <h3 className="text-lg font-bold">{title}</h3>
      </div>
      <p className="mt-1 text-sm text-ink-soft">{caption}</p>
      <div className="mt-5 flex flex-1 flex-col justify-end">{children}</div>
    </li>
  );
}

/** Key for the house drawings in the 96-design grid. */
function Legend() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
      <li className="flex items-center gap-1.5">
        <span className="h-1.5 w-3 rounded-sm bg-sun/80" aria-hidden="true" /> insulated roof
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-1.5 w-3 rounded-sm bg-shade" aria-hidden="true" /> windows
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-sun" aria-hidden="true" /> Lahore's pick
      </li>
    </ul>
  );
}
