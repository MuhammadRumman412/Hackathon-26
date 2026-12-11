import { Link } from "react-router-dom";
import { HouseSection } from "../components/HouseSection";
import { Label } from "../components/Label";

const STEPS = [
  { title: "Your city", detail: "Islamabad, Lahore or Karachi. Each has its own weather." },
  { title: "New house or upgrade", detail: "Building from scratch, or improving the house you live in." },
  { title: "Which way the house faces", detail: "Or let Climate Plot pick the best direction for a new build." },
  { title: "How your family uses the AC", detail: "All day, evenings, only bedrooms at night, or after work." },
  { title: "What you can spend", detail: "Anything from nothing to Rs 30 lakh." },
];

const RESULTS = [
  { text: "The mix of upgrades that cuts the most electricity for your budget", kind: "SIMULATED" },
  { text: "A saving range (low, typical, high) instead of one promise", kind: "SIMULATED" },
  { text: "What it costs, when it pays back, and its 10-year value", kind: "ASSUMPTION" },
  { text: "How many hours the house stays above 35 °C in a 2-6 pm power cut", kind: "SIMULATED" },
  { text: "How the plan compares with a typical house and with the usual advice", kind: "SIMULATED" },
] as const;

export function Landing() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-12 md:grid-cols-[1.05fr_1fr] md:pt-20">
        <div className="space-y-6">
          <h1 className="text-5xl font-extrabold leading-[1.02] md:text-6xl">Where should your next rupee go?</h1>
          <p className="max-w-[52ch] text-lg leading-relaxed text-ink-soft">
            Tell us your city, your house, how your family uses the AC and what you can spend. Climate Plot works out
            which upgrades (insulation, better windows, shading, an inverter AC or rooftop solar) cut the most
            electricity for that budget.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to="/plan" className="rounded-md bg-shade px-5 py-3 font-semibold text-paper hover:bg-ink">
              Plan my upgrades
            </Link>
            <Link to="/chat" className="font-semibold text-shade underline underline-offset-4">
              Describe your house in Urdu or English
            </Link>
          </div>
        </div>
        <HouseSection />
      </section>

      <section className="border-t border-line bg-paper">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">What we ask</h2>
            <ol className="mt-6 space-y-5">
              {STEPS.map((step, i) => (
                <li key={step.title} className="grid grid-cols-[2rem_1fr] gap-x-3">
                  <span className="text-2xl font-extrabold leading-none text-shade">{i + 1}</span>
                  <div>
                    <p className="font-semibold">{step.title}</p>
                    <p className="text-ink-soft">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="text-2xl font-bold">What you get back</h2>
            <ul className="mt-6 space-y-4">
              {RESULTS.map((r) => (
                <li key={r.text} className="flex items-start justify-between gap-4 border-b border-line pb-4">
                  <span>{r.text}</span>
                  <Label kind={r.kind} />
                </li>
              ))}
            </ul>
            <p className="mt-6 text-ink-soft">
              Plus a 3D model of the house with a moving sun, so you can see which windows the shading protects.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14">
        <h2 className="text-2xl font-bold">Ranges, not promises</h2>
        <dl className="mt-6 grid gap-8 md:grid-cols-3">
          <div className="space-y-2">
            <dt>
              <Label kind="SIMULATED" />
            </dt>
            <dd className="text-ink-soft">
              Worked out with an energy model of a reference house in your city, not read from your bill. Your
              house will differ, so we show a range.
            </dd>
          </div>
          <div className="space-y-2">
            <dt>
              <Label kind="ASSUMPTION" />
            </dt>
            <dd className="text-ink-soft">
              Prices and tariffs we assumed. They stay marked until a supplier quote confirms them.
            </dd>
          </div>
          <div className="space-y-2">
            <dt>
              <Label kind="BENCHMARK" />
            </dt>
            <dd className="text-ink-soft">
              A detailed EnergyPlus simulation we used to check the fast model. It is a cross-check, not proof
              against real bills.
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}
