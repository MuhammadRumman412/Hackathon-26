import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getMeta } from "../api/client";
import { Label } from "../components/Label";
import { formatPkr } from "../lib/format";
import { BUDGET_MAX, BUDGET_STEP, firstMissingStep, readPlan, writePlan, type PlanState } from "../lib/plan";
import { BEHAVIOURS, FACINGS, STATIONS, WINDOW_SIZES } from "../lib/vocab";

const STEP_TITLES = ["Your city", "New house or upgrade", "Which way the house faces", "How your family uses AC", "Your budget"];

// Compass layout: 3×3 grid with "Don't know" in the middle.
const COMPASS = ["NW", "N", "NE", "W", "", "E", "SW", "S", "SE"] as const;

export function Plan() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const plan = readPlan(params);
  const missing = firstMissingStep(plan);
  const requested = Number(params.get("step") ?? 0);
  // Never show a step whose earlier steps are still unanswered.
  const step = Math.max(0, Math.min(Number.isInteger(requested) ? requested : 0, missing ?? 4, 4));

  const go = (next: PlanState, nextStep = step) => {
    const q = writePlan(next);
    q.set("step", String(nextStep));
    setParams(q, { replace: nextStep === step });
  };
  const set = (patch: Partial<PlanState>) => go({ ...plan, ...patch });
  const canContinue = step === 4 || (missing !== null ? missing > step : true);

  const submit = () => {
    if (missing !== null) {
      go(plan, missing);
      return;
    }
    navigate(`/results?${writePlan(plan)}`);
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <nav aria-label="Plan steps">
        <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {STEP_TITLES.map((title, i) => {
            const reachable = i <= (missing ?? 4);
            return (
              <li key={title}>
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => go(plan, i)}
                  className={
                    i === step
                      ? "font-semibold text-shade underline decoration-2 underline-offset-4"
                      : reachable
                        ? "text-ink-soft hover:text-ink"
                        : "text-line"
                  }
                >
                  {i + 1}. {title}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 4) go(plan, step + 1);
          else submit();
        }}
      >
        {step === 0 && (
          <Choice legend="Which city is the house in?">
            {STATIONS.map((s) => (
              <Option
                key={s.key}
                name="city"
                checked={plan.station === s.key}
                onChange={() => set({ station: s.key })}
                title={s.city}
                detail={s.climate}
              />
            ))}
          </Choice>
        )}

        {step === 1 && (
          <>
            <Choice legend="Are you building new or upgrading?">
              <Option
                name="mode"
                checked={plan.mode === "new_build"}
                onChange={() => set({ mode: "new_build", windows: null })}
                title="Building new"
                detail="Window size and the direction the house faces are still open."
              />
              <Option
                name="mode"
                checked={plan.mode === "retrofit"}
                onChange={() => set({ mode: "retrofit", facingChosen: plan.facing !== null })}
                title="Upgrading my current house"
                detail="We keep your windows and direction and look at insulation, glazing and shading."
              />
            </Choice>
            {plan.mode === "retrofit" && (
              <Choice legend="How big are the windows on the main side?">
                {WINDOW_SIZES.map((w) => (
                  <Option
                    key={w.key}
                    name="windows"
                    checked={plan.windows === w.key}
                    onChange={() => set({ windows: w.key })}
                    title={w.name}
                  />
                ))}
              </Choice>
            )}
          </>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="text-2xl font-bold">Which way does the front of the house face?</legend>
            <p className="mt-2 text-ink-soft">
              The side with the main door or the biggest windows.
              {plan.mode === "retrofit" && " For an existing house we need the real direction."}
            </p>
            <div className="mt-6 grid max-w-sm grid-cols-3 gap-2">
              {COMPASS.map((key) =>
                key === "" ? (
                  <CompassCell
                    key="unknown"
                    label="Don't know"
                    checked={plan.facingChosen && plan.facing === null}
                    disabled={plan.mode === "retrofit"}
                    onChange={() => set({ facing: null, facingChosen: true })}
                  />
                ) : (
                  <CompassCell
                    key={key}
                    label={key}
                    title={FACINGS.find((f) => f.key === key)?.name}
                    checked={plan.facing === key}
                    onChange={() => set({ facing: key, facingChosen: true })}
                  />
                ),
              )}
            </div>
            {plan.mode === "new_build" && (
              <p className="mt-4 text-sm text-ink-soft">"Don't know" lets Climate Plot choose the best direction.</p>
            )}
          </fieldset>
        )}

        {step === 3 && (
          <Choice
            legend="How does your family use the AC in summer?"
            note="This changes the value of each upgrade a lot, so pick what you actually do."
          >
            {BEHAVIOURS.map((b) => (
              <Option
                key={b.key}
                name="ac"
                checked={plan.behaviour === b.key}
                onChange={() => set({ behaviour: b.key })}
                title={b.title}
                detail={b.detail}
              />
            ))}
          </Choice>
        )}

        {step === 4 && <BudgetStep plan={plan} set={set} />}

        <div className="mt-10 flex items-center justify-between gap-4">
          {step > 0 ? (
            <button type="button" onClick={() => go(plan, step - 1)} className="font-semibold text-shade">
              Back
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={!canContinue}
            className="rounded-md bg-shade px-5 py-3 font-semibold text-paper hover:bg-ink disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft"
          >
            {step < 4 ? "Next" : "Show my plan"}
          </button>
        </div>
      </form>
    </div>
  );
}

function BudgetStep({ plan, set }: { plan: PlanState; set: (patch: Partial<PlanState>) => void }) {
  const meta = useQuery({ queryKey: ["meta"], queryFn: getMeta, retry: 1 });
  const defaults = meta.data?.defaults;
  return (
    <div className="space-y-10">
      <div>
        <label htmlFor="budget" className="text-2xl font-bold">
          How much can you spend on upgrades?
        </label>
        <p className="mt-6 text-4xl font-extrabold text-shade">{formatPkr(plan.budget)}</p>
        <input
          id="budget"
          type="range"
          min={0}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          value={plan.budget}
          aria-valuetext={formatPkr(plan.budget)}
          onChange={(e) => set({ budget: Number(e.target.value) })}
          className="mt-4 w-full accent-shade"
        />
        <div className="flex justify-between text-sm text-ink-soft">
          <span>{formatPkr(0)}</span>
          <span>{formatPkr(BUDGET_MAX)}</span>
        </div>
      </div>

      <details className="rounded-md border border-line bg-paper p-4">
        <summary className="cursor-pointer font-semibold">Advanced settings</summary>
        <p className="mt-3 text-sm text-ink-soft">
          Leave a box empty to use Climate Plot's assumed value
          {meta.isError && " (the planning service is unreachable, so it can't be shown right now)"}.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-3">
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
            help="COP: cooling delivered per unit of electricity. Inverter ACs score higher."
            value={plan.cop}
            placeholder={defaults?.cop_cool_ASSUMPTION}
            onChange={(v) => set({ cop: v })}
          />
          <NumberField
            id="buyback"
            label="Solar buyback"
            help="Rs per unit the grid pays for solar you export under net billing."
            value={plan.buyback}
            placeholder={defaults?.buyback_pkr_per_kwh_ASSUMPTION}
            onChange={(v) => set({ buyback: v })}
          />
        </div>
        <div className="mt-5 space-y-3">
          <Toggle
            id="inverter"
            checked={plan.inverter}
            onChange={(v) => set({ inverter: v })}
            label="Include an inverter AC upgrade"
            help="Compares keeping your AC with buying an inverter AC."
          />
          <Toggle
            id="solar"
            checked={plan.solar}
            onChange={(v) => set({ solar: v })}
            label="Include rooftop solar"
            help="Adds 0-5 kW of panels to the options."
          />
        </div>
      </details>
    </div>
  );
}

function Choice({ legend, note, children }: { legend: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="mb-8">
      <legend className="text-2xl font-bold">{legend}</legend>
      {note && <p className="mt-2 text-ink-soft">{note}</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Option(props: { name: string; checked: boolean; onChange: () => void; title: string; detail?: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-md border border-line bg-paper p-4 has-[:checked]:border-shade has-[:checked]:bg-shade-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade">
      <input type="radio" name={props.name} checked={props.checked} onChange={props.onChange} className="mt-1 accent-shade" />
      <span>
        <span className="block font-semibold">{props.title}</span>
        {props.detail && <span className="block text-sm text-ink-soft">{props.detail}</span>}
      </span>
    </label>
  );
}

function CompassCell(props: { label: string; title?: string; checked: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <label
      title={props.title}
      className="flex aspect-square cursor-pointer items-center justify-center rounded-md border border-line bg-paper text-center font-semibold has-[:checked]:border-shade has-[:checked]:bg-shade has-[:checked]:text-paper has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade"
    >
      <input
        type="radio"
        name="facing"
        checked={props.checked}
        disabled={props.disabled}
        onChange={props.onChange}
        aria-label={props.title ?? props.label}
        className="sr-only"
      />
      {props.label}
    </label>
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
      <label htmlFor={props.id} className="text-sm font-semibold">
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

function Toggle(props: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; help: string }) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={props.id}
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
        aria-describedby={`${props.id}-help`}
        className="mt-1 size-4 accent-shade"
      />
      <div>
        <label htmlFor={props.id} className="font-semibold">
          {props.label} <Label kind="ASSUMPTION" />
        </label>
        <p id={`${props.id}-help`} className="text-sm text-ink-soft">
          {props.help}
        </p>
      </div>
    </div>
  );
}
