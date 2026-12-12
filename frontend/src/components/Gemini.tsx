import { useEffect, useId, useState } from "react";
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

/** Pixels the page must move in one direction before the button changes state, so a jittery scroll doesn't flicker it. */
const SCROLL_SLACK = 12;
/** Near the top or the bottom of the page the button always shows: the footer keeps room for it. */
const EDGE = 80;

/**
 * True while the reader scrolls down through a page, so the floating button steps out of the way of the
 * controls they are reaching for. Scrolling back up, or reaching the top or the bottom, brings it back.
 */
function useTuckedWhileScrollingDown() {
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let anchor = window.scrollY;
    let frame = 0;
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      if (y < EDGE || y > bottom - EDGE) {
        setTucked(false);
        anchor = y;
      } else if (Math.abs(y - anchor) > SCROLL_SLACK) {
        setTucked(y > anchor);
        anchor = y;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return [tucked, setTucked] as const;
}

/**
 * The way into the chat from every page: a Gemini-gradient ring fixed to the bottom right, a round spark
 * on phones and a labelled pill from tablet up. It slides away while the reader scrolls down so it never
 * sits on a control they are about to use, and comes back on scroll up or keyboard focus.
 * The chat page itself doesn't need it. On a results page `to` opens the chat on that plan.
 */
export function AskGeminiButton({ to = "/chat" }: { to?: string }) {
  const [tucked, setTucked] = useTuckedWhileScrollingDown();
  return (
    <Link
      to={to}
      onFocus={() => setTucked(false)}
      className={`group fixed right-4 bottom-4 z-40 rounded-full bg-[linear-gradient(120deg,#4796e3,#9177c7_55%,#ca6673)] p-[2px] shadow-[0_6px_32px_-4px_rgba(145,119,199,0.75)] transition-[translate,opacity,box-shadow] duration-300 ease-out hover:shadow-[0_8px_44px_-2px_rgba(145,119,199,0.95)] motion-reduce:transition-none sm:right-6 sm:bottom-6 ${
        tucked ? "pointer-events-none opacity-0 motion-safe:translate-y-[calc(100%+1.5rem)]" : ""
      }`}
    >
      <span className="flex size-14 items-center justify-center gap-2.5 rounded-full bg-paper text-base font-semibold text-ink sm:size-auto sm:px-5 sm:py-3">
        <GeminiSpark className="size-7 transition-transform duration-500 motion-safe:group-hover:rotate-90 sm:size-6" />
        <span className="sr-only sm:not-sr-only">Ask Gemini</span>
      </span>
    </Link>
  );
}
