import { Label } from "../components/Label";

export function AboutScience() {
  return (
    <article className="mx-auto max-w-[68ch] space-y-10 px-5 py-12 leading-relaxed">
      <header className="space-y-3">
        <h1 className="text-4xl font-extrabold">How we calculate this</h1>
        <p className="text-lg text-ink-soft">
          What Climate Plot works out, how it does it, and what it can't tell you.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Why it matters now</h2>
        <p>
          Homes use about half of Pakistan's electricity, more than any other sector (Economic Survey data for
          FY25-FY26, as reported in the press). The 2011 building energy code never covered homes; the 2023 code
          does, but enforcement is weak and it gives little advice for each climate.
        </p>
        <p>
          In 2026 net metering was replaced by net billing, and the price paid for exported solar units fell from
          about Rs 26 to roughly Rs 8-11 per unit (reports differ). A unit your house never uses is now worth several
          times a unit it exports, so cutting the load matters again, not only adding panels.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">How the plan is chosen</h2>
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            Climate Plot simulates a reference house in Islamabad, Lahore and Karachi with every combination of roof
            and wall insulation, glazing, shading overhangs, window size and orientation, using hourly weather for
            each city and four ways families actually use the AC.
          </li>
          <li>
            A fast model covers every combination. A detailed EnergyPlus simulation of a subset checks it, and the
            gap between the two sets the width of the saving range we show you.
          </li>
          <li>
            Google OR-Tools (the CP-SAT solver) then searches all the combinations at once for the mix that saves the
            most electricity within your budget, including an inverter AC and rooftop solar when you ask for them.
          </li>
        </ol>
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
          <dd>From the detailed EnergyPlus simulation: a cross-check, not proof against real bills.</dd>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Limits</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Your house is not the reference house. Size, shading from neighbours and how well it's built all change the result.</li>
          <li>Savings are shown as a range because the model can be wrong. We never promise a bill.</li>
          <li>Prices change and vary by supplier. Get quotes before you buy.</li>
          <li>Climate Plot gives no structural advice. Ask an engineer before adding weight to a roof or changing walls.</li>
          <li>The 3D model is conceptual, not a construction drawing.</li>
        </ul>
      </section>
    </article>
  );
}
