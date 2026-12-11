const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");

/** Rupees the way Pakistani families say them: "Rs 50,000", "Rs 5 lakh", "Rs 1.5 crore". */
export function formatPkr(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}Rs ${trim(abs / 1e7)} crore`;
  if (abs >= 1e5) return `${sign}Rs ${trim(abs / 1e5)} lakh`;
  return `${sign}Rs ${Math.round(abs).toLocaleString("en-US")}`;
}

/** Price per unit (kWh) to one decimal: "Rs 69.1". */
export const formatRate = (n: number) => `Rs ${n.toFixed(1).replace(/\.0$/, "")}`;

export const formatPct = (n: number) => `${n.toFixed(1)}%`;

export const formatKwh = (n: number) => `${Math.round(n).toLocaleString("en-US")} kWh/yr`;

export const formatYears = (n: number) => `${trim(n)} ${n === 1 ? "year" : "years"}`;
