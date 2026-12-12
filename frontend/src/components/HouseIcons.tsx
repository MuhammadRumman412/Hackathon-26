// Small line icons for the two ways of looking at the house: from outside, and as a room plan.

export function HouseIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 10.5 12 4l9 6.5" strokeLinejoin="round" />
      <path d="M5.5 9v10.5h13V9" strokeLinejoin="round" />
      <path d="M10 19.5v-5h4v5" />
    </svg>
  );
}

export function PlanIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="1" />
      <path d="M3.5 11h7M10.5 4.5v9M14 19.5V13h6.5" />
    </svg>
  );
}
