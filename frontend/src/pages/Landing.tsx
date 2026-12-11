import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { compareCities, getMeta } from "../api/client";
import { CityBars } from "../components/CityBars";
import { House3D } from "../components/house3d/House3DLazy";
import { Label } from "../components/Label";
import { designSummary } from "../lib/design";
import { formatPkr } from "../lib/format";
import { station, weatherLabel } from "../lib/vocab";

const SHOWCASE = { behaviour: "B1", budget_pkr: 500_000 } as const;
// Shown while the live plan loads: the house before any upgrade.
const PLAIN_HOUSE = { orientation: "S", wwr: 0.25, overhang: "none", wall: "uninsulated", roof: "uninsulated" } as const;

export function Landing() {
  const cities = useQuery({ queryKey: ["compare", SHOWCASE], queryFn: () => compareCities(SHOWCASE), retry: 1 });
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const lahore = cities.data?.plans.find((p) => p.inputs.station === "LHR");
  const weather = meta.data?.weather;

  return (
    <>
      {/* From tablet up the hero fills exactly the window under the 4rem header; type and the house scale with
          its height. Phones get the text and button first, with the house right below. */}
      <section className="mx-auto grid max-w-6xl content-center items-center gap-x-10 gap-y-[clamp(1rem,3svh,2rem)] px-5 py-[clamp(1.25rem,4svh,3rem)] md:min-h-[calc(100svh-4rem)] md:grid-cols-[1fr_1.1fr]">
        {/* A plaster halo keeps the copy readable over the moving contours. */}
        <div className="relative isolate space-y-[clamp(0.75rem,2.6svh,1.5rem)] before:absolute before:-inset-x-10 before:-inset-y-12 before:-z-10 before:rounded-[45%] before:bg-plaster/85 before:blur-2xl">
          <h1 className="text-[clamp(2.25rem,min(6.4vw,8.2svh),4.25rem)] font-extrabold leading-[1.02]">
            Where should your next rupee go?
          </h1>
          <p className="max-w-[50ch] text-base leading-relaxed text-ink-soft md:text-lg">
            Climate Plot simulates a house in your city hour by hour, then picks the insulation, window size, shading
            and direction that cut your electricity bill the most for the money you have.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to="/plan" className="rounded-md bg-shade px-5 py-3 text-lg font-semibold text-paper hover:bg-shade/85">
              Plan my upgrades
            </Link>
            <Link to="/about-the-science" className="font-semibold text-shade underline underline-offset-4">
              How we calculate
            </Link>
          </div>
          <p className="text-sm text-ink-soft">Islamabad, Lahore and Karachi. New houses and upgrades. Free, no sign-up.</p>
        </div>
        <div>
          <House3D
            options={lahore?.recommended.options ?? PLAIN_HOUSE}
            lat={station("LHR").lat}
            autoPlay
            className="h-80 w-full md:h-[min(58svh,34rem)]"
            description="A 3D model of a single-storey house with a flat roof. The sun moves across the sky and the shading overhangs keep it off the windows."
          />
          <p className="mt-2 line-clamp-2 text-sm text-ink-soft">
            {lahore
              ? `Lahore's best design for ${formatPkr(SHOWCASE.budget_pkr)}: ${designSummary(lahore.recommended.options).toLowerCase()}. Drag to turn it.`
              : "Drag to turn the house."}
          </p>
        </div>
      </section>

      <section className="border-y border-line bg-paper/90">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="grid gap-4 md:grid-cols-[1fr_1fr] md:items-end">
            <h2 className="text-3xl font-bold">What Rs 5 lakh does in each city</h2>
            <p className="text-ink-soft">
              A new 120 m² house cooled in the evenings and at night, run through the model just now.
              {weather && ` Weather: ${weatherLabel(weather)}.`}
            </p>
          </div>
          <div className="mt-8">
            {cities.data && <CityBars plans={cities.data.plans} />}
            {cities.isPending && (
              <div className="space-y-3" aria-busy="true" aria-label="Loading the city comparison">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded bg-line/60" />
                ))}
              </div>
            )}
            {cities.isError && (
              <p role="alert" className="rounded-md border border-alert p-4 text-alert">
                {cities.error.message}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-bold">How a plan is made</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          <Step n={1} title="Real weather">
            Hourly temperature and sunshine for Islamabad, Lahore and Karachi from Google Earth Engine (ERA5-Land), a
            full year for each city.
          </Step>
          <Step n={2} title="96 houses per city">
            An hourly heat model runs one house in every combination: 8 directions, 3 window sizes, with or without
            50 mm insulation, with or without 0.75 m overhangs, for each way families use the AC.
          </Step>
          <Step n={3} title="The best fit for your money">
            Google OR-Tools' CP-SAT solver picks the design with the lowest bill that fits your budget, and shows what
            the next Rs 1 lakh would add.
          </Step>
        </ol>
      </section>

      <section className="border-t border-line bg-paper/90">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="text-3xl font-bold">Every number says where it came from</h2>
          <dl className="mt-8 grid gap-8 md:grid-cols-3">
            <div className="space-y-2">
              <dt>
                <Label kind="SIMULATED" />
              </dt>
              <dd className="text-ink-soft">
                Worked out with an energy model of a reference house in your city, not read from your bill.
              </dd>
            </div>
            <div className="space-y-2">
              <dt>
                <Label kind="ASSUMPTION" />
              </dt>
              <dd className="text-ink-soft">Prices and tariffs we assumed. They stay marked until a supplier quote confirms them.</dd>
            </div>
            <div className="space-y-2">
              <dt>
                <Label kind="BENCHMARK" />
              </dt>
              <dd className="text-ink-soft">
                A detailed EnergyPlus simulation that cross-checks the fast model. Shown once those runs are in.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: string }) {
  return (
    <li className="border-t-4 border-ink pt-4">
      <p className="figure text-4xl text-shade">{n}</p>
      <h3 className="mt-3 text-xl font-bold">{title}</h3>
      <p className="mt-2 leading-relaxed text-ink-soft">{children}</p>
    </li>
  );
}
