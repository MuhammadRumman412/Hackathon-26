import { useQuery } from "@tanstack/react-query";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getMeta } from "../api/client";
import type { Facing, Meta } from "../api/types";
import { BillReader } from "../components/BillReader";
import { Label } from "../components/Label";
import { GoogleMapsPin } from "../components/GoogleMapsPin";
import type { PlotMapProps } from "../components/PlotMap";
import { loadPlotMap } from "../lib/chunks";
import { formatPkr } from "../lib/format";
import {
  BUDGET_MAX,
  BUDGET_PRESETS,
  BUDGET_STEP,
  STEP_COUNT,
  firstMissingStep,
  readPlan,
  writePlan,
  type PlanState,
} from "../lib/plan";
import { useTitle } from "../lib/useTitle";
import { BEHAVIOURS, FACINGS, STATIONS, WINDOW_SIZES, behaviourTitle, cityName, facingName } from "../lib/vocab";

const STEP_TITLES = ["City", "House", "Direction", "AC use", "Budget"];
const LAST = STEP_COUNT - 1;
const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
// Google Maps loads only when the family opens the plot finder (our part of it is prefetched).
const PlotMap = lazy(() =>
  loadPlotMap().catch(() => ({
    default: () => (
      <p role="alert" className="mt-6 rounded-md border border-alert/60 bg-paper p-4 text-sm">
        Google Maps couldn't load right now. Pick the direction on the compass below instead.
      </p>
    ),
  })),
);

export function Plan() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const plan = readPlan(params);
  const missing = firstMissingStep(plan);
  const requested = Number(params.get("step") ?? 0);
  // Never show a step whose earlier steps are still unanswered.
  const step = Math.max(0, Math.min(Number.isInteger(requested) ? requested : 0, missing ?? LAST, LAST));
  useTitle(`Plan my upgrades, step ${step + 1} of ${STEP_COUNT}: ${STEP_TITLES[step]}`);

  const go = (next: PlanState, nextStep = step) => {
    const q = writePlan(next);
    q.set("step", String(nextStep));
    setParams(q, { replace: nextStep === step });
  };
  const set = (patch: Partial<PlanState>) => go({ ...plan, ...patch });
  const canContinue = step === LAST || (missing !== null ? missing > step : true);
  // /meta lists the AC patterns the API supports; any it leaves out stay disabled.
  const supported = meta.data ? new Set(meta.data.behaviours.map((b) => b.key)) : null;

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_17rem]">
      <div className="min-w-0">
        <nav aria-label="Plan steps">
          <p className="text-sm font-semibold text-ink-soft">
            Step {step + 1} of {STEP_COUNT}
          </p>
          <ol className="mt-2 grid grid-cols-5 gap-1.5">
            {STEP_TITLES.map((title, i) => {
              const reachable = i <= (missing ?? LAST);
              return (
                <li key={title}>
                  <button
                    type="button"
                    disabled={!reachable}
                    aria-current={i === step ? "step" : undefined}
                    onClick={() => go(plan, i)}
                    className="group block w-full text-left disabled:cursor-not-allowed"
                  >
                    <span
                      className={`block h-1.5 rounded-full ${i === step ? "bg-ink" : i < (missing ?? STEP_COUNT) ? "bg-shade" : "bg-line"}`}
                    />
                    <span
                      className={`mt-1.5 block truncate text-xs sm:text-sm ${i === step ? "font-semibold text-ink" : reachable ? "text-ink-soft group-hover:text-ink" : "text-ink-soft/60"}`}
                    >
                      {title}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <form
          className="mt-10"
          onSubmit={(e) => {
            e.preventDefault();
            if (step < LAST) go(plan, step + 1);
            else if (missing !== null) go(plan, missing);
            else navigate(`/results?${writePlan(plan)}`);
          }}
        >
          {step === 0 && (
            <Choice legend="Which city is the house in?" note="Each city has its own year of hourly weather.">
              <div className="grid gap-3 sm:grid-cols-3">
                {STATIONS.map((s) => (
                  <Option
                    key={s.key}
                    name="city"
                    checked={plan.station === s.key}
                    onChange={() => set({ station: s.key })}
                  >
                    <span className="block text-2xl font-bold [font-variation-settings:'wdth'_120]">{s.city}</span>
                    <span className="mt-1 block text-sm text-ink-soft">{s.climate}</span>
                  </Option>
                ))}
              </div>
            </Choice>
          )}

          {step === 1 && (
            <>
              <Choice legend="Are you building new or upgrading?">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Option
                    name="mode"
                    checked={plan.mode === "new_build"}
                    onChange={() => set({ mode: "new_build", windows: null })}
                  >
                    <OptionText title="Building new" detail="Window size and the direction the house faces are still open." />
                  </Option>
                  <Option
                    name="mode"
                    checked={plan.mode === "retrofit"}
                    onChange={() => set({ mode: "retrofit", facingChosen: plan.facing !== null })}
                  >
                    <OptionText
                      title="Upgrading my current house"
                      detail="We keep your windows and direction, and look at insulation and shading."
                    />
                  </Option>
                </div>
              </Choice>
              {plan.mode === "retrofit" && (
                <Choice legend="How big are the windows now?" note="Roughly how much of each outside wall is glass.">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {WINDOW_SIZES.map((w) => (
                      <Option key={w.key} name="windows" checked={plan.windows === w.key} onChange={() => set({ windows: w.key })}>
                        <WindowIcon wwr={w.wwr} />
                        <OptionText title={w.name} detail={w.share} />
                      </Option>
                    ))}
                  </div>
                </Choice>
              )}
            </>
          )}

          {step === 2 && (
            <fieldset>
              <legend className="text-3xl font-bold">Which way does the front of the house face?</legend>
              <p className="mt-2 text-ink-soft">
                The side with the main door or the biggest windows.
                {plan.mode === "retrofit"
                  ? " For an existing house we need the real direction."
                  : " Not sure, or still choosing the plot? Let Climate Plot pick the best one."}
              </p>
              {MAPS_KEY && plan.station && (
                <PlotFinder
                  station={plan.station}
                  facing={plan.facing}
                  onFacing={(facing) => set({ facing, facingChosen: true })}
                  onCity={(station) => set({ station })}
                />
              )}
              <Compass
                facing={plan.facing}
                unknownChosen={plan.facingChosen && plan.facing === null}
                allowUnknown={plan.mode !== "retrofit"}
                onChange={(facing) => set({ facing, facingChosen: true })}
              />
            </fieldset>
          )}

          {step === 3 && (
            <Choice
              legend="How does your family use the AC in summer?"
              note="This changes the value of each upgrade a lot, so pick what you actually do."
            >
              <div className="grid gap-3">
                {BEHAVIOURS.map((b) => {
                  const off = supported !== null && !supported.has(b.key);
                  return (
                    <Option
                      key={b.key}
                      name="ac"
                      checked={plan.behaviour === b.key}
                      disabled={off}
                      onChange={() => set({ behaviour: b.key })}
                    >
                      <span className="grid gap-3 sm:grid-cols-[1fr_15rem] sm:items-center">
                        <OptionText
                          title={b.title}
                          detail={off ? "Coming later: this needs a room-by-room model." : b.detail}
                        />
                        <HoursStrip hours={b.hours} />
                      </span>
                    </Option>
                  );
                })}
              </div>
            </Choice>
          )}

          {step === 4 && <BudgetStep plan={plan} set={set} meta={meta.data} metaFailed={meta.isError} />}

          <div className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6">
            {step > 0 ? (
              <button type="button" onClick={() => go(plan, step - 1)} className="px-1 py-2 font-semibold text-shade">
                Back
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={!canContinue}
              className="rounded-md bg-shade px-6 py-3 font-semibold text-paper hover:bg-shade/85 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft"
            >
              {step < LAST ? "Next" : "Show my plan"}
            </button>
          </div>
        </form>
      </div>

      <Summary plan={plan} onEdit={(i) => go(plan, i)} reachable={missing ?? LAST} />
    </div>
  );
}

function Summary({ plan, onEdit, reachable }: { plan: PlanState; onEdit: (step: number) => void; reachable: number }) {
  const windows = WINDOW_SIZES.find((w) => w.key === plan.windows);
  const rows: [string, string | null][] = [
    ["City", plan.station && cityName(plan.station)],
    [
      "House",
      plan.mode && (plan.mode === "new_build" ? "Building new" : `Upgrading, ${windows ? windows.name.toLowerCase() : "windows?"}`),
    ],
    ["Direction", plan.facingChosen ? facingName(plan.facing) : null],
    ["AC use", plan.behaviour && behaviourTitle(plan.behaviour)],
    ["Budget", formatPkr(plan.budget)],
  ];
  const extras = plan.inverter ? (plan.solar ? "Inverter ACs, solar" : "Inverter ACs") : plan.solar ? "Solar" : "None";
  return (
    <aside aria-label="Your answers" className="self-start rounded-lg border border-line bg-paper p-5 lg:sticky lg:top-6">
      <h2 className="font-bold">Your answers</h2>
      <dl className="mt-3 divide-y divide-line text-sm">
        {rows.map(([label, value], i) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-2.5">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-right">
              {value && i <= reachable ? (
                <button type="button" onClick={() => onEdit(i)} className="font-semibold hover:text-shade hover:underline">
                  {value}
                </button>
              ) : (
                <span className="text-ink-soft/60">Not yet</span>
              )}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-ink-soft">Extras</dt>
          <dd className="text-right">
            {reachable >= LAST ? (
              <button type="button" onClick={() => onEdit(LAST)} className="font-semibold hover:text-shade hover:underline">
                {extras}
              </button>
            ) : (
              <span>{extras}</span>
            )}
          </dd>
        </div>
        {plan.billKwh !== null && (
          <div className="flex items-baseline justify-between gap-3 py-2.5">
            <dt className="text-ink-soft">Your bill</dt>
            <dd className="text-right">{plan.billKwh.toLocaleString("en-US")} units a year</dd>
          </div>
        )}
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-ink-soft">
        Worked out for a 120 m² (about 1,290 sq ft) single-storey house with a flat roof.
      </p>
    </aside>
  );
}

/** "Find your house on Google Maps": the step's lead option, opens the satellite plot finder on demand. */
function PlotFinder(props: PlotMapProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? (
        <Suspense fallback={<p className="mt-6 rounded-lg border border-line bg-paper p-4 text-sm text-ink-soft">Loading Google Maps…</p>}>
          <PlotMap {...props} />
        </Suspense>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="maps-call group mt-6 block w-full rounded-xl bg-[linear-gradient(115deg,#4285f4,#34a853_40%,#fbbc04_70%,#ea4335)] p-[2px] text-left shadow-[0_6px_32px_-6px_rgb(66_133_244/0.7)] transition-shadow hover:shadow-[0_10px_44px_-4px_rgb(66_133_244/0.95)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-shade"
        >
          <span className="flex items-center gap-4 rounded-[10px] bg-paper px-4 py-4 sm:px-5">
            <GoogleMapsPin className="h-12 w-auto shrink-0 transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold text-ink">Find your house on Google Maps</span>
              <span className="mt-1 block text-sm text-ink-soft">
                Search your address, see your plot from the satellite and turn the house outline to face your road. The
                direction fills in by itself.
              </span>
            </span>
            <span className="hidden shrink-0 rounded-md bg-[#1a73e8] px-4 py-2.5 font-semibold text-white sm:inline-block">
              Open the map
            </span>
          </span>
        </button>
      )}
      <p className="mt-8 text-center text-sm text-ink-soft">Or pick the direction on the compass</p>
    </>
  );
}

// Compass dial: eight directions around the house, "let Climate Plot choose" in the middle.
function Compass(props: {
  facing: Facing | null;
  unknownChosen: boolean;
  allowUnknown: boolean;
  onChange: (f: Facing | null) => void;
}) {
  return (
    <div className="relative mx-auto mt-8 aspect-square w-full max-w-[22rem]">
      <div className="absolute inset-[14%] rounded-full border-2 border-dashed border-line" aria-hidden="true" />
      {FACINGS.map((f, i) => {
        const angle = (i * 45 * Math.PI) / 180;
        const left = 50 + 41 * Math.sin(angle);
        const top = 50 - 41 * Math.cos(angle);
        return (
          <label
            key={f.key}
            title={f.name}
            style={{ left: `${left}%`, top: `${top}%` }}
            className="absolute flex size-[4.2rem] -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center rounded-full border border-line bg-paper text-center hover:border-shade has-[:checked]:border-shade has-[:checked]:bg-shade has-[:checked]:text-paper has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade"
          >
            <input
              type="radio"
              name="facing"
              checked={props.facing === f.key}
              onChange={() => props.onChange(f.key)}
              aria-label={f.name}
              className="sr-only"
            />
            <span className="text-lg font-bold leading-none">{f.key}</span>
          </label>
        );
      })}
      <label
        className={`absolute left-1/2 top-1/2 flex size-[38%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-2xl border-2 p-2 text-center text-sm font-semibold leading-tight ${
          props.allowUnknown
            ? "cursor-pointer border-ink bg-plaster hover:border-shade has-[:checked]:border-shade has-[:checked]:bg-shade has-[:checked]:text-paper has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade"
            : "border-line bg-plaster text-ink-soft"
        }`}
      >
        <input
          type="radio"
          name="facing"
          checked={props.unknownChosen}
          disabled={!props.allowUnknown}
          onChange={() => props.onChange(null)}
          className="sr-only"
        />
        <HouseGlyph />
        {props.allowUnknown ? "Let Climate Plot choose" : "Your house"}
      </label>
    </div>
  );
}

function HouseGlyph() {
  return (
    <svg viewBox="0 0 40 28" className="mb-1.5 w-10" aria-hidden="true">
      <rect x="2" y="6" width="36" height="4" fill="currentColor" />
      <rect x="5" y="10" width="30" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="17" y="16" width="6" height="10" fill="currentColor" />
    </svg>
  );
}

/** 24 hours as a strip, shaded where the AC runs. */
function HoursStrip({ hours }: { hours: [number, number][] }) {
  return (
    <span className="block" aria-hidden="true">
      <span className="relative block h-3 overflow-hidden rounded-sm bg-sun-soft">
        {hours.map(([from, to]) => (
          <span
            key={from}
            className="absolute inset-y-0 bg-shade"
            style={{ left: `${(from / 24) * 100}%`, width: `${((to - from) / 24) * 100}%` }}
          />
        ))}
      </span>
      <span className="mt-1 flex justify-between text-[11px] text-ink-soft tabular">
        <span>12 am</span>
        <span>6 am</span>
        <span>noon</span>
        <span>6 pm</span>
        <span>12 am</span>
      </span>
    </span>
  );
}

function WindowIcon({ wwr }: { wwr: number }) {
  const h = (wwr / 0.4) * 22;
  return (
    <svg viewBox="0 0 60 36" className="mb-2 w-16" aria-hidden="true">
      <rect x="1" y="1" width="58" height="34" className="fill-plaster stroke-ink" strokeWidth="2" />
      <rect x="7" y={18 - h / 2} width="46" height={h} className="fill-shade" />
    </svg>
  );
}

function BudgetStep(props: {
  plan: PlanState;
  set: (patch: Partial<PlanState>) => void;
  meta: Meta | undefined;
  metaFailed: boolean;
}) {
  const { plan, set, meta } = props;
  const defaults = meta?.defaults;
  const ac = meta?.ac_upgrade;
  const acUnits = ac && plan.behaviour ? ac.units_by_behaviour[plan.behaviour] : null;
  const acPrice = ac && plan.mode ? ac.unit_price_pkr_ASSUMPTION[plan.mode] : null;
  const solar = meta?.solar;
  const buyback = defaults?.buyback_pkr_per_kwh_ASSUMPTION;
  return (
    <div className="space-y-10">
      <div>
        <label htmlFor="budget" className="text-3xl font-bold">
          How much can you spend on upgrades?
        </label>
        <p className="mt-2 text-ink-soft">
          Only the upgrades: insulation, extra glazing, shading, and the ACs and solar below if you tick them. Not the
          house itself. Climate Plot may spend less if more wouldn't pay for itself within 10 years.
        </p>
        <p className="figure mt-8 text-6xl text-shade">{formatPkr(plan.budget)}</p>
        <input
          id="budget"
          type="range"
          min={0}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          value={plan.budget}
          aria-valuetext={formatPkr(plan.budget)}
          onChange={(e) => set({ budget: Number(e.target.value) })}
          className="mt-6 w-full accent-shade"
        />
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{formatPkr(0)}</span>
          <span>{formatPkr(BUDGET_MAX)}</span>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Quick budgets">
          {BUDGET_PRESETS.map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={plan.budget === b}
              onClick={() => set({ budget: b })}
              className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm font-semibold hover:border-shade aria-pressed:border-shade aria-pressed:bg-shade aria-pressed:text-paper"
            >
              {formatPkr(b)}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-xl font-bold">What else can the money go on?</legend>
        <Toggle
          checked={plan.inverter}
          onChange={(inverter) => set({ inverter })}
          title="Also consider inverter ACs"
          hint={
            acUnits !== null && acPrice !== null
              ? plan.mode === "retrofit"
                ? `Replaces your ${acUnits} ACs with inverter ACs at about ${formatPkr(acPrice)} each, fitted.`
                : `${acUnits} inverter ACs instead of fixed-speed ones, about ${formatPkr(acPrice)} extra each.`
              : "Swaps the ACs for inverter ACs, which use less electricity for the same cooling."
          }
        />
        <Toggle
          checked={plan.solar}
          onChange={(solar) => set({ solar })}
          title="Also consider rooftop solar"
          hint={
            solar
              ? `${solar.sizes_kwp.slice(0, -1).join(", ")} or ${solar.sizes_kwp.at(-1)} kW on the roof at about ${formatPkr(solar.price_pkr_per_kwp_ASSUMPTION)} per kW installed, no battery.${buyback ? ` Units sent to the grid earn Rs ${buyback} each.` : ""}`
              : "Panels on the flat roof, no battery."
          }
        />
      </fieldset>

      <details className="rounded-lg border border-line bg-paper p-5" open={plan.tariff !== null || plan.billKwh !== null}>
        <summary className="cursor-pointer font-semibold">Your electricity price and AC</summary>
        <p className="mt-3 text-sm text-ink-soft">
          Leave a box empty to use Climate Plot's assumed value
          {props.metaFailed && " (the planning service is unreachable, so it can't be shown right now)"}, or read your
          price off a photo of your bill.
        </p>
        <div className="mt-4">
          <BillReader
            usedRate={plan.tariff}
            usedUnits={plan.billKwh}
            onUse={({ rate, yearlyUnits }) => set({ tariff: rate, billKwh: yearlyUnits })}
          />
        </div>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <NumberField
            id="tariff"
            label="Electricity price"
            help="Rs per unit (kWh) on your bill."
            value={plan.tariff}
            placeholder={defaults?.tariff_pkr_per_kwh_ASSUMPTION}
            onChange={(v) => set({ tariff: v })}
          />
          <NumberField
            id="cop"
            label="AC efficiency"
            help="COP: cooling delivered per unit of electricity. About 3 for a regular AC, 4-5 for a good inverter AC."
            value={plan.cop}
            placeholder={defaults?.cop_cool_ASSUMPTION}
            onChange={(v) => set({ cop: v })}
          />
        </div>
      </details>
    </div>
  );
}

function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-lg border border-line bg-paper p-4 hover:border-shade has-[:checked]:border-shade has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
        className="mt-1 size-4 accent-shade"
      />
      <span className="block">
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {props.title} <Label kind="ASSUMPTION" />
        </span>
        <span className="block text-sm text-ink-soft">{props.hint}</span>
      </span>
    </label>
  );
}

function Choice({ legend, note, children }: { legend: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="mb-10">
      <legend className="text-3xl font-bold">{legend}</legend>
      {note && <p className="mt-2 text-ink-soft">{note}</p>}
      <div className="mt-6">{children}</div>
    </fieldset>
  );
}

function Option(props: { name: string; checked: boolean; disabled?: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-lg border border-line bg-paper p-4 hover:border-shade has-[:checked]:border-shade has-[:checked]:bg-shade-soft has-[:checked]:shadow-[inset_4px_0_0_var(--color-shade)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55 has-[:disabled]:hover:border-line has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade">
      <input
        type="radio"
        name={props.name}
        checked={props.checked}
        disabled={props.disabled}
        onChange={props.onChange}
        className="mt-1 accent-shade"
      />
      <span className="block min-w-0 flex-1">{props.children}</span>
    </label>
  );
}

function OptionText({ title, detail }: { title: string; detail?: string }) {
  return (
    <span className="block">
      <span className="block font-semibold">{title}</span>
      {detail && <span className="block text-sm text-ink-soft">{detail}</span>}
    </span>
  );
}

function NumberField(props: {
  id: string;
  label: string;
  help: string;
  value: number | null;
  placeholder: number | undefined;
  onChange: (v: number | null) => void;
}) {
  return (
    <div>
      <label htmlFor={props.id} className="flex items-center gap-2 text-sm font-semibold">
        {props.label} <Label kind="ASSUMPTION" />
      </label>
      <input
        id={props.id}
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={props.value ?? ""}
        placeholder={props.placeholder === undefined ? "Default" : String(props.placeholder)}
        aria-describedby={`${props.id}-help`}
        onChange={(e) => {
          const n = Number(e.target.value);
          props.onChange(e.target.value === "" || !(n > 0) ? null : n);
        }}
        className="mt-1 w-full rounded-md border border-line bg-plaster px-3 py-2"
      />
      <p id={`${props.id}-help`} className="mt-1 text-xs text-ink-soft">
        {props.help}
      </p>
    </div>
  );
}
