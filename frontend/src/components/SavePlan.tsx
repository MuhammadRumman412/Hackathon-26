import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { savePlan, shareLink, type PlanSnapshot } from "../lib/firebase";

/** Saves the plan on screen to Firestore and hands back a short link anyone can open. */
export function SavePlan({ snapshot }: { snapshot: PlanSnapshot }) {
  const save = useMutation({ mutationFn: () => savePlan(snapshot) });
  const [copied, setCopied] = useState(false);
  const link = save.data ? shareLink(save.data) : null;

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
      {link ? (
        <>
          <span className="font-semibold text-shade">Saved ✓</span>
          <input
            readOnly
            value={link}
            aria-label="Link to this plan"
            onFocus={(e) => e.target.select()}
            className="w-72 max-w-full rounded-md border border-line bg-plaster px-3 py-2"
          />
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            }}
            className="rounded-md bg-shade px-3 py-2 font-semibold text-paper hover:bg-shade/85"
          >
            {copied ? "Copied ✓" : "Copy link"}
          </button>
          <Link to="/plans" className="font-semibold text-shade underline underline-offset-2">
            My saved plans
          </Link>
        </>
      ) : (
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="rounded-md border border-shade px-4 py-2 font-semibold text-shade hover:bg-shade-soft disabled:opacity-60"
        >
          {save.isPending ? "Saving…" : "Save and share this plan"}
        </button>
      )}
      {save.isError && (
        <p role="alert" className="w-full text-right text-alert">
          Couldn't save the plan right now. Check your connection and try again.
        </p>
      )}
    </div>
  );
}
