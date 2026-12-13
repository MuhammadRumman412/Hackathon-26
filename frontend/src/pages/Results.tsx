import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { compareCities, pareto, previewRevision, recommend } from "../api/client";
import type {
  Calibration,
  DesignCard,
  RecommendRequest,
  RecommendResponse,
  RevisionResponse,
  WindowRatio,
} from "../api/types";
import { BillReader, type BillNumbers } from "../components/BillReader";
import { CityBars } from "../components/CityBars";
import { DesignChart } from "../components/DesignChart";
import { Disclaimer } from "../components/Disclaimer";
import { GeminiSpark } from "../components/Gemini";
import { House3D } from "../components/house3d/House3DLazy";
import { DoorIcon } from "../components/HouseIcons";
import { DESIGNS } from "../components/passive/designs";
import { PlanSketch } from "../components/passive/PlanSketch";
import { Label } from "../components/Label";
import { RangeBar } from "../components/RangeBar";
import { SavePlan } from "../components/SavePlan";
import { useChatLink } from "../lib/chatLink";
import { changesText, designSummary, hasOverhang, isInsulated, lowerFirst } from "../lib/design";
import { formatKwh, formatPct, formatPkr, formatRate, formatYears } from "../lib/format";
import { chatQuery, readPlan, toRequest, writePlan } from "../lib/plan";
import { useTitle } from "../lib/useTitle";
import { behaviourTitle, cityName, facingName, station, WINDOW_SIZES, windowSize } from "../lib/vocab";

// Extra monthly bill a family may accept for the windows they want.
const TOLERANCES = [0, 500, 1_000, 2_500, 5_000, 10_000];

export function Results() {
  const [params] = useSearchParams();
  const plan = readPlan(params);
  const request = toRequest(plan);
  const result = useQuery({
    queryKey: ["recommend", request],
    queryFn: () => recommend(request!),
    enabled: request !== null,
    retry: 1,
    // Keep the page (and the bill reader's numbers) on screen while a changed price or bill reruns the plan.
    placeholderData: keepPreviousData,
  });
  useTitle(request ? `Your plan for ${cityName(request.station)}` : "No plan yet");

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

  return (
    <Page>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Chip>{cityName(request.station)}</Chip>
        <Chip>{request.mode === "retrofit" ? "Upgrading a current house" : "Building new"}</Chip>
        <Chip>{request.plot_facing ? `Faces ${facingName(request.plot_facing).toLowerCase()}` : "Direction: best for you"}</Chip>
        <Chip>AC {behaviourTitle(request.behaviour).toLowerCase()}</Chip>
        <Chip>Budget {formatPkr(request.budget_pkr)}</Chip>
        {request.include_ac_choice && <Chip>Considering inverter ACs</Chip>}
        {request.include_pv && <Chip>Considering rooftop solar</Chip>}
        {request.bill_yearly_kwh && <Chip>Your bill: {Math.round(request.bill_yearly_kwh).toLocaleString("en-US")} units a year</Chip>}
        <Link to={`/plan?${writePlan(plan)}&step=4`} className="ml-1 font-semibold text-shade underline underline-offset-2">
          Change answers
        </Link>
        <Link
          to={`/design?${writePlan(plan)}&walk=1`}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-shade px-4 py-2 font-semibold text-paper hover:bg-shade/85"
        >
          <DoorIcon />
          Walk inside the passive solar house for {cityName(request.station)}
        </Link>
      </div>
      {request.behaviour === "B2" && (
        <p className="mt-3 text-sm text-ink-soft">
          Bedroom-only use is modelled as two cooled bedrooms with the rest of the house left alone, so these numbers
          are less certain than for whole-house use.
        </p>
      )}

      {result.isPending && (
        <div className="mt-8 space-y-4" aria-busy="true" aria-label="Working out your plan">
          <div className="h-56 animate-pulse rounded-xl bg-ink/15" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-72 animate-pulse rounded-xl bg-line/70" />
            <div className="h-72 animate-pulse rounded-xl bg-line/70" />
          </div>
        </div>
      )}

      {result.isError && (
        <div role="alert" className="mt-8 rounded-lg border border-alert bg-paper p-6">
          <h1 className="text-xl font-bold text-alert">Couldn't work out the plan</h1>
          <p className="mt-2">{result.error.message}</p>
          <div className="mt-4 flex flex-wrap gap-4">
            <button type="button" onClick={() => result.refetch()} className="rounded-md bg-shade px-4 py-2 font-semibold text-paper">
              Try again
            </button>
            <Link to={`/plan?${writePlan(plan)}&step=3`} className="px-1 py-2 font-semibold text-shade underline underline-offset-2">
              Change answers
            </Link>
          </div>
        </div>
      )}

      {result.data && (
        <div aria-busy={result.isPlaceholderData} className={result.isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <ResultBody data={result.data} request={request} />
        </div>
      )}
    </Page>
  );
}

function ResultBody({ data, request }: { data: RecommendResponse; request: RecommendRequest }) {
  const [params, setParams] = useSearchParams();
  const best = data.recommended;
  const tariff = data.inputs.tariff_pkr_per_kwh;
  const isNew = data.inputs.mode === "new_build";


  // A design change the family asked for lives in the URL, like the rest of the plan.
  const editWwr = WINDOW_SIZES.find((w) => String(w.wwr) === params.get("edit_wwr"))?.wwr ?? null;
  const editTol = Number(params.get("edit_tol") ?? NaN);
  const editing = isNew && editWwr !== null && Number.isFinite(editTol) && editTol >= 0;
  const revision = useQuery({
    queryKey: ["revision", request, best.design_key, editWwr, editTol],
    queryFn: () =>
      previewRevision({
        ...request,
        accepted_design_key: best.design_key,
        requested_wwr: editWwr as WindowRatio,
        max_bill_increase_pkr: editTol * 12,
      }),
    enabled: editing,
    retry: false,
  });
  const setEdit = (wwr: number | null, tol?: number) => {
    const next = new URLSearchParams(params);
    if (wwr === null) {
      next.delete("edit_wwr");
      next.delete("edit_tol");
    } else {
      next.set("edit_wwr", String(wwr));
      next.set("edit_tol", String(tol ?? 0));
    }
    setParams(next, { replace: true });
  };
  // The family's bill replaces the assumed price and matches the typical house to their yearly units;
  // both live in the URL like the rest of the plan.
  const useBill = ({ rate, yearlyUnits }: BillNumbers) => {
    const next = new URLSearchParams(params);
    next.set("tariff", String(rate));
    if (yearlyUnits !== null) next.set("units", String(yearlyUnits));
    else next.delete("units");
    setParams(next, { replace: true });
  };

  const shown = editing && revision.data ? revision.data.proposed : best;
  // The floating Ask Gemini button opens the chat on this plan and the design on screen.
  useChatLink(`/chat?${chatQuery(params, shown.design_key)}`);
  const chart = useQuery({ queryKey: ["pareto", request], queryFn: () => pareto(request), retry: 1 });
  const cities = useQuery({
    queryKey: ["compare", request],
    queryFn: () =>
      compareCities({
        behaviour: request.behaviour,
        budget_pkr: request.budget_pkr,
        plot_facing: request.plot_facing,
        tariff_pkr_per_kwh: request.tariff_pkr_per_kwh,
        cop_cool: request.cop_cool,
        include_ac_choice: request.include_ac_choice,
        include_pv: request.include_pv,
        // The same family moving city: each city's typical house uses the family's yearly units.
        bill_yearly_kwh: request.bill_yearly_kwh,
      }),
    enabled: isNew,
    retry: 1,
  });

  return (
    <div className="reveal mt-6 space-y-14">
      <div className="space-y-3">
        <SavePlan
          key={params.toString()}
          snapshot={{
            query: params.toString(),
            city: cityName(request.station),
            budget_pkr: request.budget_pkr,
            design_key: shown.design_key,
            monthly_bill_pkr: Math.round(shown.annual_bill_pkr_ASSUMPTION / 12),
            saving_pct: shown.saving_pct_SIMULATED,
          }}
        />
        <BillHero
          card={shown}
          tariff={tariff}
          calibration={data.calibration}
          bedroomsOnly={request.behaviour === "B2"}
          revision={editing ? revision.data : undefined}
          onReset={() => setEdit(null)}
        />
      </div>

      <section aria-label="Your electricity price" className="-mt-8 space-y-3">
        <p className="text-sm text-ink-soft">
          {request.tariff_pkr_per_kwh
            ? `These bills use your price: ${formatRate(tariff)} per unit`
            : `These bills use an assumed ${formatRate(tariff)} per unit`}
          {data.calibration
            ? ` and your last 12 months of units (${Math.round(data.calibration.bill_yearly_kwh).toLocaleString("en-US")}).`
            : "."}
        </p>
        <BillReader
          usedRate={request.tariff_pkr_per_kwh ?? null}
          usedUnits={request.bill_yearly_kwh ?? null}
          onUse={useBill}
        />
      </section>

      <section id="house" aria-labelledby="build-title" className="grid scroll-mt-20 gap-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <h2 className="mb-3 text-xl font-bold">Your house in 3D based on your plannings</h2>
          <House3D
            options={shown.options}
            lat={station(request.station).lat}
            solarKwp={shown.pv?.kwp ?? 0}
            className="w-full"
            canvasClassName="aspect-[16/10]"
            description={`3D model of the recommended house: ${lowerFirst(designSummary(shown.design_key))}.`}
          />
          <WalkInside city={request.station} plan={writePlan(readPlan(params)).toString()} />
        </div>
        <div>
          <h2 id="build-title" className="text-3xl font-bold">
            What to build
          </h2>
          <BuildList card={shown} currentCop={data.inputs.cop_cool} solarConsidered={!!request.include_pv} />
          {shown.option_names.length === 0 && (
            <p className="mt-4 text-ink-soft">
              Nothing to buy: within this budget the house as planned is already the best choice.
            </p>
          )}
        </div>
      </section>

      <section
        aria-labelledby="ask-title"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-paper p-6"
      >
        <div>
          <h2 id="ask-title" className="text-2xl font-bold">
            Don't like part of this design?
          </h2>
          <p className="mt-1 text-ink-soft">
            Tell Gemini what to change (windows, direction, insulation, overhangs). It reruns the numbers and shows
            how your bill moves.
          </p>
        </div>
        <Link
          to={`/chat?${chatQuery(params, shown.design_key)}`}
          className="inline-flex items-center gap-2.5 rounded-md bg-shade px-5 py-3 font-semibold text-paper hover:bg-shade/85"
        >
          <span className="grid size-6 place-items-center rounded-full bg-paper">
            <GeminiSpark className="size-4" />
          </span>
          Ask Gemini about this plan
        </Link>
      </section>

      {isNew && <ChangeDesign card={best} editing={editing} editWwr={editWwr} editTol={editTol} revision={revision} onChange={setEdit} />}

      {!editing && data.next_100k && (
        <section aria-labelledby="next-title" className="rounded-xl border-2 border-sun bg-sun-soft/60 p-6">
          <h2 id="next-title" className="text-2xl font-bold">
            What your next Rs 1 lakh buys
          </h2>
          <NextLakh next={data.next_100k} />
        </section>
      )}

      <section aria-labelledby="chart-title">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr] md:items-end">
          <h2 id="chart-title" className="text-3xl font-bold">
            {chart.data?.designs ? `All ${chart.data.designs.length} designs we simulated` : "Every design we simulated"}
          </h2>
          <p className="text-ink-soft">
            Each dot is one house for your city and AC use; houses that differ only in direction sit on almost the
            same spot. The blue line is the lowest bill each amount of money can buy.{" "}
            <Label kind="SIMULATED" /> <Label kind="ASSUMPTION" />
          </p>
        </div>
        <div className="mt-6 rounded-xl border border-line bg-paper p-4 sm:p-6">
          {chart.data?.designs ? (
            <DesignChart
              designs={chart.data.designs}
              frontier={chart.data.points}
              tariff={tariff}
              budget={request.budget_pkr}
              chosenKey={shown.design_key}
              typicalKwh={shown.reference.annual_kwh_SIMULATED}
            />
          ) : chart.isError ? (
            <p className="text-alert">{chart.error.message}</p>
          ) : (
            <div className="aspect-[720/380] animate-pulse rounded bg-line/60" />
          )}
        </div>
      </section>

      {isNew && (
        <section aria-labelledby="cities-title">
          <h2 id="cities-title" className="text-3xl font-bold">
            The same budget in other cities
          </h2>
          <p className="mt-2 text-ink-soft">
            Same house, same AC use, each city's own weather
            {request.bill_yearly_kwh
              ? `, each typical house matched to your ${Math.round(request.bill_yearly_kwh).toLocaleString("en-US")} units a year.`
              : "."}
          </p>
          <div className="mt-6">
            {cities.data ? (
              <CityBars plans={cities.data.plans} current={request.station} />
            ) : cities.isError ? (
              <p className="text-alert">{cities.error.message}</p>
            ) : (
              <div className="h-48 animate-pulse rounded bg-line/60" />
            )}
          </div>
        </section>
      )}

      {data.alternatives.length > 0 && (
        <section aria-labelledby="alt-title">
          <h2 id="alt-title" className="text-3xl font-bold">
            Other designs within budget
          </h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {data.alternatives.map((alt) => (
              <li key={alt.design_key} className="rounded-lg border border-line bg-paper p-5">
                <p className="font-semibold">{designSummary(alt.design_key)}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="flex items-center gap-1.5 text-ink-soft">
                      Bill <Label kind="ASSUMPTION" />
                    </dt>
                    <dd className="tabular mt-0.5 font-semibold">{formatPkr(alt.annual_bill_pkr_ASSUMPTION / 12)} a month</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-ink-soft">
                      Cost <Label kind="ASSUMPTION" />
                    </dt>
                    <dd className="tabular mt-0.5 font-semibold">{formatPkr(alt.incremental_cost_pkr_ASSUMPTION)}</dd>
                  </div>
                </dl>
                {alt.annual_bill_pkr_ASSUMPTION === best.annual_bill_pkr_ASSUMPTION && (
                  <p className="mt-3 text-sm text-shade">Same bill as the best plan: just a different direction.</p>
                )}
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

// Layout from the Google Stitch screen "What your next Rs 1 lakh buys" (design/stitch/next-lakh-swap-card.*):
// what the bigger plan adds and what it drops, then the net cost of the swap.
function NextLakh({ next }: { next: NonNullable<RecommendResponse["next_100k"]> }) {
  const monthly = next.extra_saving_pkr_per_year_ASSUMPTION / 12;
  const swap = next.drops.length > 0;
  return (
    <>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        {next.adds.length > 0 && (
          <>
            <dt className="text-ink-soft">Adds</dt>
            <dd className="font-semibold">{next.adds.map(lowerFirst).join(" and ")}</dd>
          </>
        )}
        {swap && (
          <>
            <dt className="text-ink-soft">Drops</dt>
            <dd className="font-semibold">{next.drops.map(lowerFirst).join(" and ")}</dd>
          </>
        )}
      </dl>
      <p className="mt-4 border-t border-line pt-4 text-lg">
        {swap ? "Swapping costs" : "Adding it costs"}{" "}
        <span className="font-bold text-sun tabular">{formatPkr(next.extra_cost_pkr_ASSUMPTION)}</span> more{" "}
        <Label kind="ASSUMPTION" />{" "}
        {Math.round(monthly) > 0 ? (
          <>
            and cuts the bill by another <span className="font-bold text-sun tabular">{formatPkr(monthly)}</span> a month (
            {formatPkr(next.extra_saving_pkr_per_year_ASSUMPTION)} a year) <Label kind="ASSUMPTION" />
          </>
        ) : (
          "and barely changes the bill"
        )}
        {next.extra_saving_pct_SIMULATED > 0 && (
          <>
            , saving another {formatPct(next.extra_saving_pct_SIMULATED)} of the typical house's electricity{" "}
            <Label kind="SIMULATED" />
          </>
        )}
        .
      </p>
    </>
  );
}

function BillHero(props: {
  card: DesignCard;
  tariff: number;
  calibration: Calibration | null;
  bedroomsOnly: boolean;
  revision?: RevisionResponse;
  onReset: () => void;
}) {
  const { card, tariff, calibration, revision } = props;
  // With a matched bill the typical house uses the family's own yearly units, so this is their real average bill.
  const typical = (card.reference.annual_kwh_SIMULATED * tariff) / 12;
  const planned = card.annual_bill_pkr_ASSUMPTION / 12;
  const saved = typical - planned;
  const isNew = card.mode === "new_build";
  const typicalLabel = calibration ? (isNew ? "Typical house, matched to your bill" : "Your house now") : "Typical house";
  const solar = card.pv !== null;
  return (
    <section aria-labelledby="hero-title" className="overflow-hidden rounded-2xl border border-shade/25 bg-shade-soft text-ink">
      {revision && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-sun px-6 py-3 text-plaster">
          <p className="font-semibold">
            Your edited design: {changesText(revision.accepted.design_key, revision.proposed.design_key) || "no change"}.{" "}
            {revision.bill_delta_pkr_ASSUMPTION > 0
              ? `${formatPkr(revision.bill_delta_pkr_ASSUMPTION / 12)} a month more than the best plan.`
              : "Same bill as the best plan."}
          </p>
          <button type="button" onClick={props.onReset} className="font-semibold underline underline-offset-2">
            Back to the best plan
          </button>
        </div>
      )}
      <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h1 id="hero-title" className="text-lg font-semibold text-ink/85">
            {revision ? "Your design's electricity bill" : "Your electricity bill with the best plan"}
          </h1>
          <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
            <div>
              <p className="text-sm text-ink-soft">{typicalLabel}</p>
              <p className="figure mt-1 text-3xl text-ink-soft line-through decoration-2">{formatPkr(typical)}</p>
            </div>
            <div>
              <p className="text-sm text-ink-soft">With this plan</p>
              <p className="figure mt-1 text-6xl text-sun sm:text-7xl">{formatPkr(planned)}</p>
            </div>
          </div>
          <p className="mt-2 text-ink/85">a month, on average across the year</p>
          <p className="mt-2 text-sm text-ink-soft">
            {calibration
              ? `Matched to your bill: ${Math.round(calibration.bill_yearly_kwh).toLocaleString("en-US")} units a year.`
              : `The typical house is ${props.bedroomsOnly ? "a house with only its bedrooms cooled at night" : "a whole house used the way you picked"}. Add your bill below to match it to what your family really uses.`}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="text-lg">
              {Math.round(saved) > 0 ? (
                <>
                  Saves <span className="font-bold">{formatPkr(saved)}</span> a month
                </>
              ) : (
                "About the same bill"
              )}
              {card.saving_pct_SIMULATED > 0 && (
                <>
                  {" "}
                  and <span className="font-bold">{formatPct(card.saving_pct_SIMULATED)}</span> of the electricity
                  {solar ? " bought from the grid" : ""}
                </>
              )}
            </p>
            <span className="flex gap-1.5">
              <Label kind="SIMULATED" />
              <Label kind="ASSUMPTION" />
            </span>
          </div>
          {card.saving_range_pct_SIMULATED && (
            <div className="mt-6 max-w-md rounded-md bg-paper p-4 text-ink">
              <RangeBar range={card.saving_range_pct_SIMULATED} />
            </div>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 self-end border-t border-ink/15 pt-6 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <HeroStat label="Upgrade cost" value={formatPkr(card.incremental_cost_pkr_ASSUMPTION)} />
          <HeroStat
            label="Pays back in"
            value={
              card.payback_years_ASSUMPTION === null
                ? "Doesn't pay back"
                : card.payback_years_ASSUMPTION < 1
                  ? `${Math.max(1, Math.round(card.payback_years_ASSUMPTION * 12))} months`
                  : formatYears(card.payback_years_ASSUMPTION)
            }
          />
          {card.npv_10y_pkr_ASSUMPTION !== null && (
            <HeroStat label="Worth over 10 years" value={formatPkr(card.npv_10y_pkr_ASSUMPTION)} />
          )}
          <HeroStat
            label={solar ? "Bought from the grid a year" : "Electricity a year"}
            value={formatKwh(card.annual_kwh_SIMULATED)}
            simulated
          />
        </dl>
      </div>
    </section>
  );
}

function HeroStat({ label, value, simulated }: { label: string; value: string; simulated?: boolean }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-sm text-ink-soft">
        {label} <Label kind={simulated ? "SIMULATED" : "ASSUMPTION"} />
      </dt>
      <dd className="figure mt-1.5 text-2xl">{value}</dd>
    </div>
  );
}

interface BuildRow {
  title: string;
  detail: string;
  cost: number | null;
  kept?: boolean;
  /** Greyed out: an upgrade left out. */
  skipped?: boolean;
  labels?: ("SIMULATED" | "ASSUMPTION")[];
}

function BuildList({ card, currentCop, solarConsidered }: { card: DesignCard; currentCop: number; solarConsidered: boolean }) {
  const o = card.options;
  const cost = (item: string) => card.spend_breakdown?.find((s) => s.item === item)?.cost_pkr_ASSUMPTION ?? null;
  const isNew = card.mode === "new_build";
  const size = windowSize(o.wwr);
  const units = (n: number) => `${n} ${n === 1 ? "unit" : "units"}`;
  const rows: BuildRow[] = [
    {
      title: isNew ? `Face the front ${facingName(o.orientation).toLowerCase()}` : `Front faces ${facingName(o.orientation).toLowerCase()}`,
      detail: isNew ? "Set when you place the house on the plot." : "Kept as it is.",
      cost: null,
      kept: !isNew,
    },
    {
      title: size ? `${size.name}, ${size.share}` : `${Math.round(o.wwr * 100)}% windows`,
      detail: isNew ? "The same on every side of the house, single clear glass." : "Kept as they are.",
      cost: cost("Additional glazing"),
      kept: !isNew,
    },
    {
      title: isInsulated(o) ? "50 mm insulation on the roof and walls" : "No insulation",
      detail: isInsulated(o) ? "Keeps the day's heat out of the rooms." : "Not worth it within this budget.",
      cost: cost("50 mm insulation"),
      skipped: !isInsulated(o),
    },
    {
      title: hasOverhang(o) ? "0.75 m shading over every window" : "No window shading",
      detail: hasOverhang(o) ? "A concrete or metal ledge that blocks the high summer sun." : "Not worth it within this budget.",
      cost: cost("Overhang"),
      skipped: !hasOverhang(o),
    },
  ];
  if (card.ac) {
    const upgrade = card.ac.choice === "inverter_upgrade";
    rows.push({
      title: upgrade
        ? isNew
          ? "Buy inverter ACs, not fixed-speed"
          : `Replace ${card.ac.units} ACs with inverter ACs`
        : isNew
          ? "Regular fixed-speed ACs"
          : "Keep the ACs you have",
      detail: upgrade
        ? `${units(card.ac.units)}, efficiency (COP) ${card.ac.cop_ASSUMPTION} instead of ${currentCop} for cooling.`
        : "Inverter ACs aren't worth it within this budget.",
      cost: card.ac.cost_pkr_ASSUMPTION,
      skipped: !upgrade,
      labels: ["ASSUMPTION"],
    });
  }
  if (solarConsidered) {
    const pv = card.pv;
    const n = (v: number) => Math.round(v).toLocaleString("en-US");
    rows.push(
      pv
        ? {
            title: `${pv.kwp} kW of rooftop solar`,
            detail: `Makes ${n(pv.yield_kwh_SIMULATED)} units a year; the house uses ${n(pv.self_use_kwh_SIMULATED)} itself and ${n(pv.export_kwh_SIMULATED)} go to the grid at Rs ${pv.buyback_pkr_per_kwh_ASSUMPTION} each.`,
            cost: pv.cost_pkr_ASSUMPTION,
            labels: ["SIMULATED", "ASSUMPTION"],
          }
        : { title: "No solar", detail: "Not worth it within this budget.", cost: null, skipped: true },
    );
  }
  return (
    <div className="mt-5">
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <li key={r.title} className="flex items-start justify-between gap-4 py-4">
            <div>
              <p className={`font-semibold ${r.skipped ? "text-ink-soft" : ""}`}>{r.title}</p>
              <p className="text-sm text-ink-soft">
                {r.detail}
                {r.labels?.map((k) => (
                  <span key={k} className="ml-1.5 inline-block align-middle">
                    <Label kind={k} />
                  </span>
                ))}
              </p>
            </div>
            <p className="tabular shrink-0 text-right font-semibold">
              {r.cost !== null ? formatPkr(r.cost) : r.kept ? "" : "Rs 0"}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center justify-between gap-4 text-lg">
        <span className="flex items-center gap-2 font-bold">
          Total <Label kind="ASSUMPTION" />
        </span>
        <span className="figure text-2xl">{formatPkr(card.incremental_cost_pkr_ASSUMPTION)}</span>
      </p>
    </div>
  );
}

function ChangeDesign(props: {
  card: DesignCard;
  editing: boolean;
  editWwr: number | null;
  editTol: number;
  revision: { isFetching: boolean; isError: boolean; error: Error | null };
  onChange: (wwr: number | null, tol?: number) => void;
}) {
  const { card, revision } = props;
  const [wwr, setWwr] = useState<number>(props.editWwr ?? WINDOW_SIZES.find((w) => w.wwr !== card.options.wwr)!.wwr);
  const [tol, setTol] = useState<number>(props.editing ? props.editTol : 1_000);
  return (
    <section aria-labelledby="change-title" className="rounded-xl border border-line bg-paper p-6 sm:p-8">
      <h2 id="change-title" className="text-3xl font-bold">
        Want different windows?
      </h2>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        Pick the window size you'd like and how much more you'd accept on the bill. Climate Plot finds the best house
        with those windows inside your budget.
      </p>
      <form
        className="mt-6 grid gap-6 md:grid-cols-[1fr_auto_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          props.onChange(wwr, tol);
        }}
      >
        <fieldset>
          <legend className="text-sm font-semibold">Window size</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {WINDOW_SIZES.map((w) => {
              const current = w.wwr === card.options.wwr;
              return (
                <label
                  key={w.key}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${current ? "cursor-not-allowed border-dashed border-line text-ink-soft" : "cursor-pointer border-line hover:border-shade has-[:checked]:border-shade has-[:checked]:bg-shade has-[:checked]:text-paper has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade"}`}
                >
                  <input
                    type="radio"
                    name="edit-wwr"
                    className="sr-only"
                    disabled={current}
                    checked={!current && wwr === w.wwr}
                    onChange={() => setWwr(w.wwr)}
                  />
                  {w.name}
                  {current && " (best plan)"}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="block text-sm font-semibold">
          Extra bill I'd accept
          <select
            value={tol}
            onChange={(e) => setTol(Number(e.target.value))}
            className="mt-2 block w-full rounded-md border border-line bg-plaster px-3 py-2 font-normal"
          >
            {TOLERANCES.map((t) => (
              <option key={t} value={t}>
                {t === 0 ? "Not a rupee more" : `Up to ${formatPkr(t)} a month`}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-shade px-5 py-2.5 font-semibold text-paper hover:bg-shade/85">
          {revision.isFetching ? "Checking…" : "Find this design"}
        </button>
      </form>
      {props.editing && revision.isError && (
        <p role="alert" className="mt-5 rounded-md border border-alert p-4 text-alert">
          {revision.error?.message.startsWith("No design")
            ? `No house with ${windowSize(props.editWwr ?? 0)?.name.toLowerCase()} fits your budget for ${props.editTol === 0 ? "the same bill" : `up to ${formatPkr(props.editTol)} more a month`}. Allow a bigger increase or raise the budget.`
            : revision.error?.message}
        </p>
      )}
    </section>
  );
}

/** The invitation into the city's passive solar house, to walk through it room by room. */
function WalkInside({ city, plan }: { city: RecommendRequest["station"]; plan: string }) {
  const design = DESIGNS[city];
  return (
    <div className="mt-4 grid items-center gap-4 rounded-xl border border-sun/45 bg-sun-soft/60 p-4 sm:grid-cols-[7.5rem_1fr]">
      <PlanSketch design={design} decorative className="hidden h-24 w-full sm:block" />
      <div>
        <h3 className="text-lg font-bold text-balance">Walk inside an optimal house built for {cityName(city)}'s sun</h3>
        <p className="mt-1 text-sm text-ink-soft">
          The {design.name.toLowerCase()}, furnished. Go room by room and watch where the sun gets in on 21 June and
          21 December.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            to={`/design?${plan}&walk=1`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sun px-5 font-bold text-plaster shadow-[0_0_24px_rgba(226,180,90,0.45)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
          >
            <DoorIcon />
            Enter the house
          </Link>
          <Link to={`/design?${plan}`} className="text-sm font-semibold text-shade underline underline-offset-4">
            See the design from outside
          </Link>
        </div>
      </div>
    </div>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-line bg-paper px-3 py-1">{children}</span>;
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-6xl px-5 py-8">{children}</div>;
}
