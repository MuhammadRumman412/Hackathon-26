import Lenis from "lenis";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { backdropCovered, subscribeBackdrop } from "../lib/backdrop";
import { ChatLinkContext } from "../lib/chatLink";
import { Disclaimer } from "./Disclaimer";
import { AskGeminiButton, GeminiSpark } from "./Gemini";
import { HouseIcon } from "./HouseIcons";
import { Topography } from "./Topography";

// The landing page gets the live, touchable terrain; inner pages keep a faint, still copy so the
// numbers stay easy to read and the GPU stays free for the 3D house. Additive (dark-mode) lines in
// the dusk-blue accent, dim enough to stay behind the content.
const TERRAIN = {
  landing: { opacity: 0.55, speed: 0.18, morph: 0.12, glow: 0.45, markers: "plus", mouseInteraction: true },
  inner: { opacity: 0.22, speed: 0, morph: 0, glow: 0, markers: "none", mouseInteraction: false },
} as const;

/**
 * Lenis smooth scrolling, set up like the portfolio (Lenis 1.3.27, autoRaf, default feel; it switches
 * itself off for prefers-reduced-motion). A new page starts at the top, so a glide from the last
 * page doesn't carry over.
 */
function useSmoothScroll(pathname: string) {
  const lenis = useRef<Lenis | null>(null);
  useEffect(() => {
    const instance = new Lenis({ autoRaf: true });
    lenis.current = instance;
    return () => {
      instance.destroy();
      lenis.current = null;
    };
  }, []);
  useEffect(() => {
    lenis.current?.scrollTo(0, { immediate: true });
  }, [pathname]);
}

export function Layout() {
  const { pathname } = useLocation();
  useSmoothScroll(pathname);
  const [chatLink, setChatLink] = useState<string | null>(null);
  const terrain = TERRAIN[pathname === "/" ? "landing" : "inner"];
  // A full-screen 3D view on top (the house walkthrough) pauses the terrain behind it.
  const covered = useSyncExternalStore(subscribeBackdrop, backdropCovered);
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <Topography
          {...terrain}
          paused={covered}
          color="#8fb3d1"
          lineCount={22}
          lineWidth={1.1}
          elevation={0.9}
          tilt={30}
          hoverEffect="lift"
          mouseStrength={0.5}
          clickEffect="pulse"
        />
      </div>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20 focus:bg-paper focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="relative z-10 h-16 border-b border-line/80 bg-plaster/90">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-5 sm:gap-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Climate Plot home">
            <Mark />
            <span className="whitespace-nowrap text-lg font-extrabold [font-variation-settings:'wdth'_125] sm:text-xl">
              Climate Plot
            </span>
          </Link>
          <nav aria-label="Main" className="flex items-center gap-3 text-sm font-medium sm:gap-5">
            <NavLink
              to="/design"
              className={({ isActive }) =>
                `hidden items-center gap-2 whitespace-nowrap rounded-md border px-3 py-2 font-semibold sm:inline-flex ${isActive ? "border-shade bg-shade-soft text-ink" : "border-shade/70 text-shade hover:bg-shade-soft hover:text-ink"}`
              }
            >
              <HouseIcon className="size-4" />
              House designs
            </NavLink>
            <NavLink
              to="/about-the-science"
              className={({ isActive }) =>
                `hidden lg:inline ${isActive ? "text-shade underline decoration-2 underline-offset-4" : "text-ink-soft hover:text-ink"}`
              }
            >
              How we calculate
            </NavLink>
            {/* Small screens use the floating Ask Gemini button instead. */}
            <NavLink
              to="/chat"
              className={({ isActive }) =>
                `hidden items-center gap-1.5 md:flex ${isActive ? "text-shade underline decoration-2 underline-offset-4" : "text-ink-soft hover:text-ink"}`
              }
            >
              <GeminiSpark className="size-4" />
              Ask Gemini
            </NavLink>
            <NavLink
              to="/plan"
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-2 font-semibold sm:px-3.5 ${isActive ? "bg-shade-soft text-ink ring-1 ring-shade/60" : "bg-shade text-paper hover:bg-shade/85"}`
              }
            >
              Plan my upgrades
            </NavLink>
          </nav>
        </div>
      </header>
      {/* Phones: the header only fits the plan button, so the other pages get their own row. */}
      <nav aria-label="More pages" className="relative z-10 flex border-b border-line/80 bg-plaster/90 text-sm font-semibold sm:hidden">
        <NavLink
          to="/design"
          className={({ isActive }) =>
            `flex min-h-11 flex-1 items-center justify-center gap-2 ${isActive ? "bg-shade-soft text-ink" : "text-shade"}`
          }
        >
          <HouseIcon className="size-4" />
          House designs
        </NavLink>
        <NavLink
          to="/about-the-science"
          className={({ isActive }) =>
            `flex min-h-11 flex-1 items-center justify-center border-l border-line/80 ${isActive ? "bg-shade-soft text-ink" : "text-ink-soft"}`
          }
        >
          How we calculate
        </NavLink>
      </nav>
      <main id="main" className="relative z-10 flex-1">
        <ChatLinkContext.Provider value={setChatLink}>
          <Outlet />
        </ChatLinkContext.Provider>
      </main>
      <footer className="relative z-10 border-t border-line bg-paper/80">
        {/* Room under the footer at every width, so the floating Ask Gemini button never covers its links. */}
        <div className="mx-auto grid max-w-6xl gap-4 px-5 pt-8 pb-24 md:grid-cols-[1fr_auto] md:items-end">
          <div className="space-y-2">
            <Disclaimer />
            <p className="text-sm text-ink-soft">
              Built at GDG BuilderSpace 2026. Weather from Google Earth Engine, design search by Google OR-Tools,
              assistant by Google Gemini.
            </p>
          </div>
          <div className="flex gap-5 text-sm font-semibold text-shade">
            <Link to="/design" className="underline underline-offset-2">
              House designs
            </Link>
            <Link to="/plans" className="underline underline-offset-2">
              My saved plans
            </Link>
            <Link to="/about-the-science" className="underline underline-offset-2 lg:hidden">
              How we calculate
            </Link>
          </div>
        </div>
      </footer>
      {pathname !== "/chat" && <AskGeminiButton to={chatLink ?? undefined} />}
    </div>
  );
}

/** Flat roof under a sun: the product in one glyph. */
function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
      <circle cx="23" cy="9" r="5" className="fill-sun" />
      <rect x="4" y="14" width="20" height="3" className="fill-ink" />
      <rect x="6" y="17" width="16" height="11" className="fill-paper stroke-ink" strokeWidth="2" />
      <rect x="10" y="20" width="8" height="3" className="fill-shade" />
    </svg>
  );
}
