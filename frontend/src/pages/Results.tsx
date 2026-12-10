import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { recommend } from "../api/client";
import type { DesignCard, RecommendResponse } from "../api/types";
import { Disclaimer } from "../components/Disclaimer";
import { Label } from "../components/Label";
import { RangeBar } from "../components/RangeBar";
import { formatKwh, formatPct, formatPkr, formatYears } from "../lib/format";
import { readPlan, toRequest, writePlan } from "../lib/plan";
import { behaviourTitle, cityName, facingName } from "../lib/vocab";

export function Results() {
  const [params] = useSearchParams();
  const plan = readPlan(params);
  const request = toRequest(plan);
  const result = useQuery({
    queryKey: ["recommend", request],
    queryFn: () => recommend(request!),
    enabled: request !== null,
    retry: 1,
  });

  if (!request) {
    return (
      <Page>
        <h1 className="text-3xl font-bold">No plan to show yet</h1>
        <p className="mt-3 text-ink-soft">Answer the five planning questions and your results appear here.</p>
        <Link to={`/plan?${params}`} className="mt-6 inline-block rounded-md bg-shade px-5 py-3 font-semibold text-paper">
          Start planning
        </Link>
      </Page>
    );
  }

  const editLink = `/plan?${writePlan(plan)}&step=4`;
  return (
    <Page>
      <p className="text-ink-soft">
        {cityName(request.station)}, {request.mode === "retrofit" ? "upgrading a current house" : "building new"},{" "}
        {request.plot_facing ? `facing ${facingName(request.plot_facing).toLowerCase()}` : "direction left to Climate Plot"}, AC{" "}
        {behaviourTitle(request.behaviour).toLowerCase()}, budget {formatPkr(request.budget_pkr)}.{" "}
        <Link to={editLink} className="font-semibold text-shade underline underline-offset-2">
          Change
        </Link>
      </p>

      {result.isPending && (
        <div className="mt-8 space-y-4" aria-busy="true" aria-label="Working out your plan">
          <div className="h-10 w-2/3 animate-pulse rounded bg-line" />
          <div className="h-40 animate-pulse rounded bg-line" />
        </div>
      )}

      {result.isError && (
        <div role="alert" className="mt-8 rounded-md border border-alert bg-paper p-5">
          <h1 className="text-xl font-bold text-alert">Couldn't work out the plan</h1>
          <p className="mt-2">{result.error.message}</p>
          <button
            type="button"
            onClick={() => result.refetch()}
            className="mt-4 rounded-md bg-shade px-4 py-2 font-semibold text-paper"
          >
            Try again
          </button>
        </div>
      )}

      {result.data && <ResultBody data={result.data} />}
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-5xl px-5 py-10">{children}</div>;
}

function ResultBody({ data }: { data: RecommendResponse }) {
  const best = data.recommended;
  return (
    <div className="mt-8 space-y-12">
      <section aria-labelledby="best-title" className="rounded-lg border border-line bg-paper p-6">
        <h1 id="best-title" className="text-3xl font-bold">
          Best use of your budget
        </h1>
        <Upgrades card={best} />
        <div className="mt-8 grid gap-8 md:grid-cols-[2fr_1fr]">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              Simulated saving for a reference house <Label kind="SIMULATED" />
            </p>
            {best.saving_range_pct_SIMULATED ? (
              <div className="mt-3">
                <RangeBar range={best.saving_range_pct_SIMULATED} />
              </div>
            ) : (
              <p className="mt-2 text-3xl font-extrabold text-shade">{formatPct(best.saving_pct_SIMULATED)}</p>
            )}
            <p className="mt-3 text-sm text-ink-soft">
              Confidence: <span className="font-semibold text-ink">{best.confidence}</span>
              {best.confidence === "lower" && " (cooling only bedrooms is the hardest pattern to simulate)"}
            </p>
            {best.saving_pct_eplus_BENCHMARK !== null && (
              <p className="mt-2 flex items-center gap-2 text-sm">
                EnergyPlus cross-check: {formatPct(best.saving_pct_eplus_BENCHMARK)} <Label kind="BENCHMARK" />
              </p>
            )}
          </div>
          <dl className="space-y-4">
            <Stat label="Upgrade cost" value={formatPkr(best.incremental_cost_pkr_ASSUMPTION)} kind="ASSUMPTION" />
            <Stat
              label="Pays back in"
              value={best.payback_years_ASSUMPTION === null ? "Doesn't pay back" : formatYears(best.payback_years_ASSUMPTION)}
              kind="ASSUMPTION"
            />
            {best.npv_10y_pkr_ASSUMPTION !== null && (
              <Stat label="10-year value" value={formatPkr(best.npv_10y_pkr_ASSUMPTION)} kind="ASSUMPTION" />
            )}
          </dl>
        </div>
      </section>

      <section aria-labelledby="compare-title">
        <h2 id="compare-title" className="text-2xl font-bold">
          Compared with
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Compare title="A typical house" kwh={data.reference.annual_kwh_SIMULATED} />
          {data.conventional_rules_result && (
            <Compare
              title="The usual advice"
              kwh={data.conventional_rules_result.annual_kwh_SIMULATED}
              versus={data.reference.annual_kwh_SIMULATED}
            />
          )}
          <Compare title="Your plan" kwh={best.annual_kwh_SIMULATED} versus={data.reference.annual_kwh_SIMULATED} highlight />
        </div>
      </section>

      {data.next_100k && (
        <section aria-labelledby="next-title">
          <h2 id="next-title" className="text-2xl font-bold">
            What your next Rs 1 lakh buys
          </h2>
          <p className="mt-3">
            Adding <span className="font-semibold">{data.next_100k.adds.join(", ")}</span> for{" "}
            {formatPkr(data.next_100k.extra_cost_pkr_ASSUMPTION)} more <Label kind="ASSUMPTION" /> raises the simulated
            saving by {formatPct(data.next_100k.extra_saving_pct_SIMULATED)} <Label kind="SIMULATED" />
          </p>
        </section>
      )}

      {data.alternatives.length > 0 && (
        <section aria-labelledby="alt-title">
          <h2 id="alt-title" className="text-2xl font-bold">
            Other good options
          </h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {data.alternatives.map((alt) => (
              <li key={alt.design_key} className="rounded-md border border-line bg-paper p-4">
                <Upgrades card={alt} />
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="flex items-center gap-2 text-ink-soft">
                      Cost <Label kind="ASSUMPTION" />
                    </dt>
                    <dd className="font-semibold">{formatPkr(alt.incremental_cost_pkr_ASSUMPTION)}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-ink-soft">
                      Typical saving <Label kind="SIMULATED" />
                    </dt>
                    <dd className="font-semibold">
                      {formatPct(alt.saving_range_pct_SIMULATED?.p50 ?? alt.saving_pct_SIMULATED)}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="border-t border-line pt-6">
        <Disclaimer text={data.disclaimer} />
        <Link to="/about-the-science" className="mt-2 inline-block text-sm font-semibold text-shade underline">
          How we calculate this
        </Link>
      </section>
    </div>
  );
}

function Upgrades({ card }: { card: DesignCard }) {
  const items = card.spend_breakdown ?? card.option_names.map((item) => ({ item, cost_pkr_ASSUMPTION: null }));
  if (items.length === 0) return <p className="mt-4 text-ink-soft">No upgrades: the house as it is.</p>;
  return (
    <ul className="mt-4 flex flex-wrap gap-2">
      {items.map((i) => (
        <li key={i.item} className="rounded-full border border-shade bg-shade-soft px-3 py-1 text-sm">
          {i.item}
          {i.cost_pkr_ASSUMPTION !== null && <span className="text-ink-soft">, {formatPkr(i.cost_pkr_ASSUMPTION)}</span>}
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, kind }: { label: string; value: string; kind: "ASSUMPTION" | "SIMULATED" }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-sm text-ink-soft">
        {label} <Label kind={kind} />
      </dt>
      <dd className="text-2xl font-bold">{value}</dd>
    </div>
  );
}

function Compare({ title, kwh, versus, highlight }: { title: string; kwh: number; versus?: number; highlight?: boolean }) {
  const diff = versus === undefined ? null : kwh - versus;
  return (
    <div className={`rounded-md border p-4 ${highlight ? "border-shade bg-shade-soft" : "border-line bg-paper"}`}>
      <p className="font-semibold">{title}</p>
      <p className="mt-2 flex items-center gap-2 text-xl font-bold">
        {formatKwh(kwh)} <Label kind="SIMULATED" />
      </p>
      {diff !== null && (
        <p className="mt-1 text-sm text-ink-soft">
          {diff <= 0 ? `${formatKwh(-diff)} less` : `${formatKwh(diff)} more`} than a typical house
        </p>
      )}
    </div>
  );
}
