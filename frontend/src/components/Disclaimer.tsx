export const DEFAULT_DISCLAIMER =
  "All energy results are simulated. All prices are assumptions until confirmed by supplier quotes. EnergyPlus results are a simulation benchmark, not validation against real electricity bills.";

export function Disclaimer({ text = DEFAULT_DISCLAIMER }: { text?: string }) {
  return <p className="max-w-[70ch] text-sm leading-relaxed text-ink-soft">{text}</p>;
}
