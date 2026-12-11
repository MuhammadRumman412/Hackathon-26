import { useId } from "react";
import { Link } from "react-router-dom";

// Gemini's four-point spark (path from Simple Icons, CC0) in the Gemini blue → violet → rose gradient.
const SPARK =
  "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81";

export function GeminiSpark({ className = "size-5" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4796e3" />
          <stop offset="0.55" stopColor="#9177c7" />
          <stop offset="1" stopColor="#ca6673" />
        </linearGradient>
      </defs>
      <path d={SPARK} fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * The way into the chat from every page: a pill with a Gemini-gradient ring, fixed to the bottom right.
 * The chat page itself doesn't need it. On a results page `to` opens the chat on that plan.
 */
export function AskGeminiButton({ to = "/chat" }: { to?: string }) {
  return (
    <Link
      to={to}
      className="group fixed right-4 bottom-4 z-40 rounded-full bg-[linear-gradient(120deg,#4796e3,#9177c7_55%,#ca6673)] p-[2px] shadow-[0_6px_32px_-4px_rgba(145,119,199,0.75)] transition-shadow hover:shadow-[0_8px_44px_-2px_rgba(145,119,199,0.95)] sm:right-6 sm:bottom-6"
    >
      <span className="flex items-center gap-2.5 rounded-full bg-paper px-5 py-3 text-base font-semibold text-ink">
        <GeminiSpark className="size-6 transition-transform duration-500 motion-safe:group-hover:rotate-90" />
        Ask Gemini
      </span>
    </Link>
  );
}
