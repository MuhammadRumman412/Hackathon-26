import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { readBill } from "../api/client";
import { digest, geminiUnavailable, saveAnswer, savedAnswer } from "../lib/savedAnswers";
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

// The sample bill's printed numbers, for when Gemini can't read it right now (free daily limit).
const SAMPLE_READING: BillReading = {
  is_electricity_bill: true,
  company: "LESCO",
  bill_month: "2026-11",
  units_kwh: 412,
  amount_due_pkr: 28450,
  rate_pkr_per_kwh: 69.1,
  rate_plausible: true,
  history: [
    ["2026-10", 548, 39210], ["2026-09", 702, 51980], ["2026-08", 786, 58450], ["2026-07", 812, 60330],
    ["2026-06", 744, 55120], ["2026-05", 605, 43890], ["2026-04", 389, 26770], ["2026-03", 301, 19840],
    ["2026-02", 286, 18610], ["2026-01", 318, 21150], ["2025-12", 335, 22480], ["2025-11", 398, 27060],
  ].map(([month, units_kwh, bill_pkr]) => ({ month: month as string, units_kwh: units_kwh as number, bill_pkr: bill_pkr as number })),
  yearly_units_kwh: 6224,
  problem: null,
  model: "printed numbers",
};

/** Where a reading came from: Gemini now, Gemini earlier in this browser, or the sample's printed numbers. */
type Source = "gemini" | "saved" | "printed";

// The API accepts up to this many units a year from a bill.
const MAX_YEARLY_UNITS = 200_000;

export interface BillNumbers {
  /** Average Rs per unit, taxes in. */
  rate: number;
  /** Units used over the last 12 months; null when the family doesn't have them. */
  yearlyUnits: number | null;
}

/**
 * Reads the units and amount off a photo of the family's electricity bill (Gemini), lets them correct
 * both, and hands back the bill's average rate per unit and its last 12 months of units.
 */
export function BillReader(props: {
  onUse: (numbers: BillNumbers) => void;
  usedRate: number | null;
  usedUnits: number | null;
}) {
  const { onUse, usedRate, usedUnits } = props;
  const [reading, setReading] = useState<BillReading | null>(null);
  // Typing the numbers in by hand, without a photo.
  const [manual, setManual] = useState(false);
  const [units, setUnits] = useState("");
  const [amount, setAmount] = useState("");
  const [yearly, setYearly] = useState("");
  const [source, setSource] = useState<Source>("gemini");
  // Progress while Gemini reads: the photo being read, which step it's on and when it started.
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<"preparing" | "reading">("preparing");
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  // Each read gets a number; a reading that arrives after the family switched to typing is dropped.
  const run = useRef(0);
  const read = useMutation({
    mutationFn: async (input: File | "sample"): Promise<{ reading: BillReading; source: Source; id: number }> => {
      const id = ++run.current;
      setPhase("preparing");
      setStartedAt(Date.now());
      setNow(Date.now());
      const photo = input === "sample" ? await sampleBill() : input;
      setPhotoUrl(URL.createObjectURL(photo));
      const image = await photoToJpegBase64(photo);
      setPhase("reading");
      const key = await digest(image);
      try {
        const reading = await readBill({ image_base64: image, mime_type: "image/jpeg" });
        saveAnswer("bill", key, reading);
        return { reading, source: "gemini", id };
      } catch (err) {
        if (!geminiUnavailable(err)) throw err;
        const saved = savedAnswer<BillReading>("bill", key);
        if (saved) return { reading: saved, source: "saved", id };
        if (input === "sample") return { reading: SAMPLE_READING, source: "printed", id };
        throw err;
      }
    },
    onSuccess: ({ reading: r, source: from, id }) => {
      if (id !== run.current) return;
      setReading(r);
      setSource(from);
      setUnits(r.units_kwh?.toString() ?? "");
      setAmount(r.amount_due_pkr?.toString() ?? "");
      setYearly(r.yearly_units_kwh?.toString() ?? "");
    },
  });

  // A seconds counter while the bill is being read.
  useEffect(() => {
    if (!read.isPending) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [read.isPending]);

  useEffect(() => {
    if (!photoUrl) return;
    return () => URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));

  const u = Number(units);
  const a = Number(amount);
  const rate = u > 0 && a > 0 ? Math.round((a / u) * 10) / 10 : null;
  const plausible = rate !== null && rate >= PLAUSIBLE[0] && rate <= PLAUSIBLE[1];
  const y = Number(yearly);
  const yearlyUnits = y > 0 && y <= MAX_YEARLY_UNITS ? Math.round(y) : null;
  const yearlyBad = yearly.trim() !== "" && yearlyUnits === null;
  const showFields = !read.isPending && (manual || (reading !== null && reading.is_electricity_bill));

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
        {!showFields && (
          <>
            {" "}
            or{" "}
            <button
              type="button"
              onClick={() => setManual(true)}
              className="font-semibold text-shade underline underline-offset-2"
            >
              type the numbers in
            </button>
          </>
        )}
      </p>

      {read.isError && (
        <p role="alert" className="mt-4 text-alert">
          {read.error.message}
        </p>
      )}

      {read.isPending && (
        // Layout from the Google Stitch screen "Use your own electricity bill panel"
        // (design/stitch/bill-reading-panel.*): the photo, three steps, and how long it has taken.
        <div className="mt-5 flex flex-wrap gap-5 border-t border-line pt-5">
          {photoUrl && (
            <img
              src={photoUrl}
              alt="The bill being read"
              className="h-36 w-28 shrink-0 rounded-md border border-line object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <ol className="grid gap-3" aria-live="polite">
              {[
                { text: "Photo made smaller for upload", state: phase === "preparing" ? "now" : "done" },
                { text: "Gemini is reading the units and the amount", state: phase === "reading" ? "now" : "next" },
                { text: "You check the numbers before they're used", state: "next" },
              ].map((step) => (
                <li
                  key={step.text}
                  aria-current={step.state === "now" ? "step" : undefined}
                  className={`flex items-center gap-3 ${step.state === "next" ? "text-ink-soft" : step.state === "now" ? "font-semibold" : ""}`}
                >
                  {step.state === "done" ? (
                    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-shade" aria-hidden="true">
                      <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                      <path d="m6.3 10.2 2.5 2.5 4.9-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    </svg>
                  ) : (
                    <span className="grid size-5 shrink-0 place-items-center" aria-hidden="true">
                      <span
                        className={`rounded-full ${step.state === "now" ? "size-3 bg-shade motion-safe:animate-pulse" : "size-2 bg-line"}`}
                      />
                    </span>
                  )}
                  {step.text}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-ink-soft tabular">
              {elapsed === 1 ? "1 second" : `${elapsed} seconds`}. Reading a bill usually takes under 30 seconds.
            </p>
            <button
              type="button"
              onClick={() => {
                run.current++;
                read.reset();
                setManual(true);
              }}
              className="mt-3 min-h-11 font-semibold text-shade underline underline-offset-2"
            >
              Type the numbers in instead
            </button>
          </div>
        </div>
      )}

      {(reading || manual) && !read.isPending && (
        <div className="mt-5 border-t border-line pt-5" aria-live="polite">
          {reading && !reading.is_electricity_bill ? (
            <p className="text-alert">
              This doesn't look like an electricity bill{reading.problem ? `: ${reading.problem}` : ""}. Try a photo of the
              bill's front.
            </p>
          ) : (
            <>
              {reading ? (
                <p className="text-sm text-ink-soft">
                  {source === "printed"
                    ? "Gemini isn't answering right now, so these are the sample bill's printed numbers."
                    : `${source === "saved" ? "Gemini can't answer right now; this is how it read the same photo earlier: " : "Gemini read"}${reading.company ? ` a ${reading.company} bill` : " your bill"}${monthName(reading.bill_month) ? ` for ${monthName(reading.bill_month)}` : ""}. Check the numbers against the paper.`}
                  {reading.problem && ` Note: ${reading.problem}`}
                </p>
              ) : (
                <p className="text-sm text-ink-soft">Copy these from your latest bill.</p>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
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
                <label className="block text-sm font-semibold">
                  Units in the last 12 months
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={yearly}
                    placeholder="Optional"
                    aria-describedby="bill-yearly-help"
                    onChange={(e) => setYearly(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-line bg-plaster px-3 py-2 font-normal"
                  />
                </label>
              </div>
              <p id="bill-yearly-help" className="mt-2 text-xs text-ink-soft">
                {reading?.yearly_units_kwh != null
                  ? "Added up from the 12-month table on your bill. "
                  : "Most bills print a table of the last 12 months: add up the units. "}
                With it, the typical house is matched to what your family really uses.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={!plausible || yearlyBad}
                  onClick={() => rate !== null && onUse({ rate, yearlyUnits })}
                  className="rounded-md bg-shade px-4 py-2 font-semibold text-paper hover:bg-shade/85 disabled:bg-line disabled:text-ink-soft"
                >
                  {rate !== null ? "Use my bill" : "Enter the units and the amount"}
                </button>
                {rate !== null && plausible && <p className="text-sm">{formatRate(rate)} per unit</p>}
                {rate !== null && !plausible && (
                  <p className="text-sm text-alert">
                    {formatRate(rate)} a unit is unlikely for a Pakistani bill. Check the units and the amount.
                  </p>
                )}
                {yearlyBad && (
                  <p className="text-sm text-alert">
                    Enter the 12 months of units as one number up to {MAX_YEARLY_UNITS.toLocaleString("en-US")}, or leave
                    it empty.
                  </p>
                )}
                {usedRate !== null && usedRate === rate && usedUnits === yearlyUnits && (
                  <p className="text-sm font-semibold text-shade">In use ✓</p>
                )}
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                The price per unit is the amount ÷ the units, so taxes and fixed charges are spread over each unit.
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
