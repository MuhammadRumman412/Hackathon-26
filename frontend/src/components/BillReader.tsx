import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { readBill } from "../api/client";
import type { BillReading } from "../api/types";
import { formatRate } from "../lib/format";
import { GeminiSpark } from "./Gemini";

// Long side of the photo sent to Gemini: enough for a bill's small print, small enough for the server's
// 4.5 MB request limit once encoded.
const MAX_SIDE = 2000;
// An average rate (taxes in) outside this band means a number was misread.
const PLAUSIBLE = [15, 150] as const;

async function photoToJpegBase64(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't open that photo. Try a JPG or PNG.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("This browser can't open that photo. Try a JPG or PNG.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const monthName = (ym: string | null) => {
  const m = ym?.match(/^(\d{4})-(\d{2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1).toLocaleString("en-GB", { month: "long", year: "numeric" }) : null;
};

// A made-up LESCO bill in public/, for anyone without a bill to hand (judges, demos).
const SAMPLE_BILL = `${import.meta.env.BASE_URL}sample-bill.png`;

async function sampleBill(): Promise<Blob> {
  const res = await fetch(SAMPLE_BILL);
  if (!res.ok) throw new Error("The sample bill didn't load. Try again.");
  return res.blob();
}

/**
 * Reads the units and amount off a photo of the family's electricity bill (Gemini), lets them correct
 * both, and hands back the bill's average rate per unit.
 */
export function BillReader({ onUse, usedRate }: { onUse: (rate: number) => void; usedRate: number | null }) {
  const [reading, setReading] = useState<BillReading | null>(null);
  const [units, setUnits] = useState("");
  const [amount, setAmount] = useState("");
  const read = useMutation({
    mutationFn: async (source: File | "sample") => {
      const photo = source === "sample" ? await sampleBill() : source;
      return readBill({ image_base64: await photoToJpegBase64(photo), mime_type: "image/jpeg" });
    },
    onSuccess: (r) => {
      setReading(r);
      setUnits(r.units_kwh?.toString() ?? "");
      setAmount(r.amount_due_pkr?.toString() ?? "");
    },
  });

  const u = Number(units);
  const a = Number(amount);
  const rate = u > 0 && a > 0 ? Math.round((a / u) * 10) / 10 : null;
  const plausible = rate !== null && rate >= PLAUSIBLE[0] && rate <= PLAUSIBLE[1];

  return (
    <div className="rounded-lg border border-line bg-paper p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-prose">
          <p className="font-semibold">Use your own electricity bill</p>
          <p className="mt-1 text-sm text-ink-soft">
            Take or choose a photo of your bill. Gemini reads the units and the amount; you check them before they're used.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-full bg-[linear-gradient(120deg,#4796e3,#9177c7_55%,#ca6673)] p-[2px] font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-shade">
          <span className="flex items-center gap-2 rounded-full bg-paper px-4 py-2">
            <GeminiSpark className="size-5" />
            {read.isPending ? "Reading your bill…" : reading ? "Read another bill" : "Read my bill with Gemini"}
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={read.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) read.mutate(file);
            }}
          />
        </label>
      </div>
      <p className="mt-3 text-sm">
        No bill to hand?{" "}
        <button
          type="button"
          disabled={read.isPending}
          onClick={() => read.mutate("sample")}
          className="font-semibold text-shade underline underline-offset-2 disabled:text-ink-soft"
        >
          Try a sample bill
        </button>{" "}
        <a
          href={SAMPLE_BILL}
          target="_blank"
          rel="noreferrer"
          className="text-ink-soft underline underline-offset-2"
        >
          (see it)
        </a>
      </p>

      {read.isError && (
        <p role="alert" className="mt-4 text-alert">
          {read.error.message}
        </p>
      )}

      {reading && !read.isPending && (
        <div className="mt-5 border-t border-line pt-5" aria-live="polite">
          {!reading.is_electricity_bill ? (
            <p className="text-alert">
              This doesn't look like an electricity bill{reading.problem ? `: ${reading.problem}` : ""}. Try a photo of the
              bill's front.
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-soft">
                Gemini read{reading.company ? ` a ${reading.company} bill` : " your bill"}
                {monthName(reading.bill_month) ? ` for ${monthName(reading.bill_month)}` : ""}. Check both numbers against
                the paper.
                {reading.problem && ` Note: ${reading.problem}`}
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Units used this month
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-line bg-plaster px-3 py-2 font-normal"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Amount payable (Rs)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-line bg-plaster px-3 py-2 font-normal"
                  />
                </label>
              </div>
              {reading.yearly_units_kwh !== null && (
                <p className="mt-3 text-sm text-ink-soft">
                  Your bill's last 12 months add up to {reading.yearly_units_kwh.toLocaleString("en-US")} units.
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={!plausible}
                  onClick={() => rate !== null && onUse(rate)}
                  className="rounded-md bg-shade px-4 py-2 font-semibold text-paper hover:bg-shade/85 disabled:bg-line disabled:text-ink-soft"
                >
                  {rate !== null ? `Use ${formatRate(rate)} per unit` : "Enter both numbers"}
                </button>
                {rate !== null && !plausible && (
                  <p className="text-sm text-alert">
                    {formatRate(rate)} a unit is unlikely for a Pakistani bill. Check the units and the amount.
                  </p>
                )}
                {usedRate !== null && usedRate === rate && <p className="text-sm font-semibold text-shade">In use ✓</p>}
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                The amount ÷ the units, so taxes and fixed charges are spread over each unit.
              </p>
            </>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-ink-soft">
        The photo goes to Google Gemini to be read; Climate Plot doesn't keep it. On Gemini's free tier Google may use it
        to improve its products, so cover your name and address if you like.
      </p>
    </div>
  );
}
