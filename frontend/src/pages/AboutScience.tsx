import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getMeta } from "../api/client";
import { Label } from "../components/Label";
import { formatPkr } from "../lib/format";
import { useTitle } from "../lib/useTitle";
import { weatherLabel } from "../lib/vocab";

export function AboutScience() {
  useTitle("How we calculate");
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const d = meta.data?.defaults;
  const ac = meta.data?.ac_upgrade;
  const solar = meta.data?.solar;
  const b2Weather = meta.data?.weather_by_behaviour?.B2;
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
            (none or 0.75 m overhangs). That is 96 houses per city, each for four ways families run the AC. Rooms are
            cooled to 26 °C and heated to 20 °C while the AC is on. Each house can also get inverter ACs and 3, 5 or 8
            kW of rooftop solar.
          </Step>
          <Step n={3} title="Choosing">
            Google OR-Tools' CP-SAT solver picks the design with the lowest 10-year cost (the upgrade plus 10 years of
            bills) whose upgrade cost fits your budget. So it can leave part of the budget unspent when spending more
            wouldn't pay for itself within 10 years. It then checks what Rs 1 lakh more would add.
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
          <Row
            label="Inverter AC, existing house"
            value={ac ? `${formatPkr(ac.unit_price_pkr_ASSUMPTION.retrofit)} per unit, fitted` : null}
          />
          <Row
            label="Inverter AC, new house"
            value={ac ? `${formatPkr(ac.unit_price_pkr_ASSUMPTION.new_build)} extra per unit` : null}
          />
          <Row
            label="Rooftop solar"
            value={solar ? `${formatPkr(solar.price_pkr_per_kwp_ASSUMPTION)} per kW, installed` : null}
          />
          <Row
            label="Solar units sold to the grid"
            value={d?.buyback_pkr_per_kwh_ASSUMPTION ? `Rs ${d.buyback_pkr_per_kwh_ASSUMPTION} per unit` : null}
          />
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Matching to your bill</h2>
        <p>
          The typical house is a whole 120 m² house used the way you picked, so its bill can be far from yours. Add the
          units from your bill's last 12 months and Climate Plot scales the typical house to use the same units a year.
          It scales the heating and AC part and keeps lights and appliances as they are. If your units are below what
          lights and appliances alone would use, it scales the whole house instead.
        </p>
        <p>
          The typical bill then equals your real average bill, and every design is scaled by the same factors. It is
          still a model of a reference house, not of your house.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Inverter ACs</h2>
        <p>
          An inverter AC is assumed to cool with a seasonal efficiency (COP) of {ac ? ac.inverter_cop_ASSUMPTION : "…"},
          against {d ? d.cop_cool_ASSUMPTION : "…"} for the AC you have now. Savings on heating are left out. A whole
          house needs {ac ? ac.units_by_behaviour.B1 : "…"} units; cooling only the bedrooms needs{" "}
          {ac ? ac.units_by_behaviour.B2 : "…"}. For an existing house the price is a 1.5-ton DC inverter AC, fitted.
          For a new house it is only the extra over a fixed-speed AC, which you would buy anyway.{" "}
          <Label kind="ASSUMPTION" />
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Rooftop solar</h2>
        <p>
          Panels are on-grid with no battery, facing south at a 20° tilt, with 14% system and 4% inverter losses. Their
          output is simulated hour by hour from the year's weather, and the part made while the house is using power
          is used at home. A unit the house uses itself saves the full price. A unit sent to the grid earns{" "}
          {d?.buyback_pkr_per_kwh_ASSUMPTION ? `Rs ${d.buyback_pkr_per_kwh_ASSUMPTION}` : "the buyback rate"} under net
          billing (NEPRA Prosumer Regulations 2026, in force since 9 February 2026). Not every connection qualifies, so
          check with your electricity company. <Label kind="SIMULATED" /> <Label kind="ASSUMPTION" />
        </p>
        <p>
          With solar, the energy shown is the units bought from the grid, and the bill is those units at your price
          minus the exported units at the buyback rate.
        </p>
        <p>
          To work out how much solar the house uses itself, the model uses the same yearly appliance use, shifted to
          when it happens: a fridge running all the time (118 W, from NEECA's figure for a non-inverter fridge), about
          150 W more from 8 am to 6 pm while someone is at home (a ceiling fan, TV and water pump), and the rest in
          the evening. If both adults work and the AC runs after work, nobody is home in the day, so the rest falls
          before work and in the evening. The yearly units stay the same; only how much of them solar can cover
          changes. The heat from these appliances still follows the simpler pattern inside the house model, an
          approximation. <Label kind="ASSUMPTION" />
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Only bedrooms at night</h2>
        <p>
          For this AC pattern the model splits the house in two: two 15 m² bedrooms (a quarter of the house) cooled from
          10 pm to 7 am, and the rest of the house, which floats with the weather. Heat passes between them through the
          inside walls (100 W/K). Because this is a simpler two-zone model, these plans are marked lower confidence.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Where the weather comes from</h2>
        <p>
          Whole-house AC patterns use hourly 2023 ERA5-Land weather read through Google Earth Engine
          {meta.data?.weather ? ` (${weatherLabel(meta.data.weather)})` : ""}. The bedroom-only model and the solar
          output use 2023 ERA5 weather through Open-Meteo: temperature from ERA5-Land, sunshine from ERA5
          {b2Weather ? ` (${b2Weather.source}, ${b2Weather.period})` : ""}.
        </p>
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
          <li>Cooling only the bedrooms uses a simple two-zone model, not a room-by-room one.</li>
          <li>Solar output ignores shade from water tanks and neighbouring buildings.</li>
          <li>Fridge and daytime appliance use is one assumed pattern for every home; yours may be higher or lower.</li>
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
