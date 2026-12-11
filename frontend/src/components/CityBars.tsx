import { Link } from "react-router-dom";
import type { RecommendResponse, StationKey } from "../api/types";
import { formatPct, formatPkr } from "../lib/format";
import { requestToQuery } from "../lib/plan";
import { cityName } from "../lib/vocab";
import { Label } from "./Label";

/** Monthly bill of the typical house vs the best plan, one row per city, cheapest first. */
export function CityBars({ plans, current }: { plans: RecommendResponse[]; current?: StationKey }) {
  const rows = plans.map((p) => ({
    plan: p,
    typical: (p.reference.annual_kwh_SIMULATED * p.inputs.tariff_pkr_per_kwh) / 12,
    best: p.recommended.annual_bill_pkr_ASSUMPTION / 12,
  }));
  const max = Math.max(...rows.map((r) => r.typical));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-5 rounded-sm bg-line" aria-hidden="true" /> Typical house
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-5 rounded-sm bg-shade" aria-hidden="true" /> Best plan for the budget
        </span>
        <span className="flex items-center gap-2">
          Monthly bill <Label kind="ASSUMPTION" />
        </span>
      </div>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {rows.map(({ plan, typical, best }) => {
          const key = plan.inputs.station as StationKey;
          const isCurrent = key === current;
          return (
            <li key={key} className="grid gap-3 py-5 sm:grid-cols-[9rem_1fr_8rem] sm:items-center">
              <div>
                <p className="text-lg font-bold [font-variation-settings:'wdth'_118]">{cityName(key)}</p>
                {isCurrent && <p className="text-sm text-ink-soft">Your city</p>}
              </div>
              <div className="space-y-1.5" aria-hidden="true">
                <Bar width={typical / max} className="bg-line" text={formatPkr(typical)} />
                <Bar width={best / max} className="bg-shade" text={formatPkr(best)} strong />
              </div>
              <p className="sr-only">
                Typical house {formatPkr(typical)} a month, best plan {formatPkr(best)} a month.
              </p>
              <div className="flex items-baseline justify-between gap-3 sm:block sm:text-right">
                <p>
                  <span className="figure text-2xl text-shade">{formatPct(plan.recommended.saving_pct_SIMULATED)}</span>{" "}
                  <span className="text-sm text-ink-soft">less electricity</span>
                </p>
                {!isCurrent && (
                  <Link
                    to={`/results?${requestToQuery(plan.inputs)}`}
                    className="text-sm font-semibold text-shade underline underline-offset-2"
                  >
                    Open this plan
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Bar({ width, className, text, strong }: { width: number; className: string; text: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`h-3.5 rounded-sm ${className}`} style={{ width: `${Math.max(width * 70, 2)}%` }} />
      <span className={`tabular whitespace-nowrap text-sm ${strong ? "font-semibold" : "text-ink-soft"}`}>
        {text} a month
      </span>
    </div>
  );
}
