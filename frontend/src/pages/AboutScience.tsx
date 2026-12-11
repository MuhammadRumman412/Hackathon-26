import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getMeta } from "../api/client";
import { Label } from "../components/Label";
import { formatPkr } from "../lib/format";
import { weatherLabel } from "../lib/vocab";

export function AboutScience() {
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const d = meta.data?.defaults;
  const rate = (key: string) => {
    const value = meta.data?.rates_pkr_per_m2_ASSUMPTION?.[key];
    return value === undefined ? null : `${formatPkr(value)} per m²`;
  };
  return (
    <article className="mx-auto max-w-[68ch] space-y-12 px-5 py-12 leading-relaxed">
      <header className="space-y-3">
        <h1 className="text-5xl font-extrabold">How we calculate this</h1>
        <p className="text-lg text-ink-soft">What Climate Plot works out, how it does it, and what it can't tell you.</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Why it matters now</h2>
        <p>
          Homes use about half of Pakistan's electricity, more than any other sector (Economic Survey data for
          FY25-FY26, as reported in the press). The 2011 building energy code never covered homes; the 2023 code does,
          but enforcement is weak and it gives little advice for each climate.
        </p>
        <p>
          In 2026 net metering was replaced by net billing, and the price paid for exported solar units fell from about
          Rs 26 to roughly Rs 8-11 per unit (reports differ). A unit your house never uses is now worth several times a
          unit it exports, so cutting the load matters again, not only adding panels.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">How the plan is chosen</h2>
        <ol className="space-y-5">
          <Step n={1} title="Weather">
            Hourly air temperature and sunshine for Islamabad, Lahore and Karachi come from Copernicus ERA5-Land, read
            through Google Earth Engine at each city's coordinates
            {meta.data?.weather ? ` (in use now: ${weatherLabel(meta.data.weather)})` : ""}.
          </Step>
          <Step n={2} title="Simulation">
            An hourly heat model of a 12 × 10 m, 3 m high single-storey house runs every combination of 8 directions, 3
            window sizes (15%, 25% or 40% of each wall), roof and wall insulation (none or 50 mm) and window shading
            (none or 0.75 m overhangs). That is 96 houses per city, each for three ways families run the AC. Rooms are
            cooled to 26 °C and heated to 20 °C while the AC is on.
          </Step>
          <Step n={3} title="Choosing">
            Google OR-Tools' CP-SAT solver picks the design with the lowest yearly bill whose upgrade cost fits your
            budget, breaking ties by the lower cost. It then checks what Rs 1 lakh more would add.
          </Step>
          <Step n={4} title="Comparing">
            Savings are measured against a typical house facing the same way: medium windows, no insulation, no
            shading. For an existing house, against your house as it is now.
          </Step>
        </ol>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">The prices we assume</h2>
        <p>
          Every price below is a prototype assumption, not a supplier quote. Add your own electricity price and AC
          efficiency in the planner to replace the first two.
        </p>
        <dl className="divide-y divide-line border-y border-line">
          <Row label="Electricity" value={d ? `${formatPkr(d.tariff_pkr_per_kwh_ASSUMPTION)} per unit, flat` : null} />
          <Row label="AC efficiency (COP)" value={d ? String(d.cop_cool_ASSUMPTION) : null} />
          <Row label="50 mm insulation" value={rate("50 mm insulation")} />
          <Row label="Extra glazing above 15%" value={rate("Additional glazing")} />
          <Row label="Window overhangs" value={rate("Overhang")} />
        </dl>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">What the labels mean</h2>
        <dl className="grid grid-cols-[6.5rem_1fr] items-baseline gap-x-3 gap-y-4">
          <dt>
            <Label kind="SIMULATED" />
          </dt>
          <dd>Output of the energy model for a reference house, not your bill.</dd>
          <dt>
            <Label kind="ASSUMPTION" />
          </dt>
          <dd>Depends on an assumed price, tariff or rate until a supplier quote confirms it.</dd>
          <dt>
            <Label kind="BENCHMARK" />
          </dt>
          <dd>From a detailed EnergyPlus simulation: a cross-check, not proof against real bills. Not available yet.</dd>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Limits</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Your house is not the reference house. Size, shading from neighbours and how well it's built all change the result.</li>
          <li>The model treats the house as one room and ignores humidity, so Karachi's sticky heat is underplayed.</li>
          <li>Cooling only the bedrooms, rooftop solar and an inverter AC upgrade need a bigger model and come later.</li>
          <li>Bills use one flat price per unit. Real Pakistani tariffs rise in slabs, so big savings can be worth more.</li>
          <li>Climate Plot gives no structural advice. Ask an engineer before adding weight to a roof or changing walls.</li>
          <li>The 3D model is conceptual, not a construction drawing.</li>
        </ul>
      </section>
    </article>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2.5rem_1fr] gap-x-3">
      <span className="figure text-3xl text-shade">{n}</span>
      <div>
        <h3 className="font-bold">{title}</h3>
        <p className="mt-1 text-ink-soft">{children}</p>
      </div>
    </li>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt>{label}</dt>
      <dd className="tabular font-semibold">{value ?? "…"}</dd>
    </div>
  );
}
