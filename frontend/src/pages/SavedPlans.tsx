import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { loadPlan, myPlans, shareLink, type SavedPlan } from "../lib/firebase";
import { formatPct, formatPkr } from "../lib/format";
import { useTitle } from "../lib/useTitle";

/** `/s/:id`: a shared plan link. Looks the plan up in Firestore and opens its results. */
export function SharedPlan() {
  const { id = "" } = useParams();
  const plan = useQuery({ queryKey: ["saved-plan", id], queryFn: () => loadPlan(id), retry: 1 });
  useTitle(
    plan.isError ? "Couldn't open this plan" : plan.data === null ? "Saved plan not found" : "Opening a saved plan",
  );

  if (plan.data) return <Navigate to={`/results?${plan.data.query}`} replace />;
  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      {plan.isPending && <p className="text-ink-soft">Opening the saved plan…</p>}
      {(plan.isError || plan.data === null) && (
        <>
          <h1 className="text-3xl font-bold">
            {plan.isError ? "Couldn't open this plan" : "This saved plan doesn't exist"}
          </h1>
          <p className="mt-3 text-ink-soft">
            {plan.isError
              ? "Check your connection and try the link again."
              : "The link may be cut short. Ask for it again, or make your own plan."}
          </p>
          <Link to="/plan" className="mt-6 inline-block rounded-md bg-shade px-5 py-3 font-semibold text-paper">
            Make a plan
          </Link>
        </>
      )}
    </div>
  );
}

/** `/plans`: the plans saved from this browser. */
export function MyPlans() {
  const plans = useQuery({ queryKey: ["my-plans"], queryFn: myPlans, retry: 1, staleTime: 0 });
  useTitle("My saved plans");

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-3xl font-bold">My saved plans</h1>
      <p className="mt-2 text-ink-soft">
        Plans you saved in this browser. Each one has a link you can send to family or a builder.
      </p>

      {plans.isPending && <p className="mt-8 text-ink-soft">Loading your plans…</p>}
      {plans.isError && (
        <p role="alert" className="mt-8 text-alert">
          Couldn't load your plans. Check your connection and refresh the page.
        </p>
      )}
      {plans.data?.length === 0 && (
        <div className="mt-8 rounded-lg border border-line bg-paper p-6">
          <p>No saved plans in this browser yet. Make a plan, then press “Save and share this plan” on its results.</p>
          <Link to="/plan" className="mt-4 inline-block rounded-md bg-shade px-5 py-3 font-semibold text-paper">
            Make a plan
          </Link>
        </div>
      )}
      {plans.data && plans.data.length > 0 && (
        <ul className="mt-8 space-y-4">
          {plans.data.map((p) => (
            <PlanRow key={p.id} plan={p} />
          ))}
        </ul>
      )}
    </div>
  );
}

function PlanRow({ plan }: { plan: SavedPlan }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-paper p-5">
      <div>
        <p className="font-semibold">
          {plan.city}, budget {formatPkr(plan.budget_pkr)}
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          About {formatPkr(plan.monthly_bill_pkr)} a month, {formatPct(plan.saving_pct)} less electricity than a typical
          house.{plan.createdAt && ` Saved ${plan.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`}
        </p>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(shareLink(plan.id));
            setCopied(true);
          }}
          className="font-semibold text-shade underline underline-offset-2"
        >
          {copied ? "Link copied ✓" : "Copy link"}
        </button>
        <Link to={`/results?${plan.query}`} className="rounded-md bg-shade px-4 py-2 font-semibold text-paper">
          Open
        </Link>
      </div>
    </li>
  );
}
