import { Link, NavLink, Outlet } from "react-router-dom";
import { Disclaimer } from "./Disclaimer";
import Topography from "./Topography";

const NAV = [
  { to: "/plan", label: "Plan upgrades" },
  { to: "/chat", label: "Ask in Urdu or English" },
  { to: "/about-the-science", label: "How we calculate" },
];

export function Layout() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Topography
        color="#4f7cff"
        lineCount={22}
        lineWidth={1.2}
        elevation={0.75}
        foreground={0}
        tilt={32}
        speed={0.4}
        direction="forward"
        glow={1.2}
        depthOfField={0.4}
        fog={0.35}
        hoverEffect="lift"
        clickEffect="pulse"
        markers="plus"
        style={{ position: "fixed", inset: 0, zIndex: 0, width: "100vw", height: "100vh", pointerEvents: "none" }}
      />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:bg-paper focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="relative z-10 border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-5 py-4">
          <Link to="/" className="text-xl font-extrabold [font-variation-settings:'wdth'_125]">
            Climate Plot
          </Link>
          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      isActive ? "text-shade underline decoration-2 underline-offset-4" : "text-ink-soft hover:text-ink"
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" className="relative z-10 flex-1">
        <Outlet />
      </main>
      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto max-w-6xl space-y-2 px-5 py-6">
          <Disclaimer />
          <p className="text-sm text-ink-soft">
            Built for GDG BuilderSpace 2026 on Google Cloud, Firebase and Gemini.{" "}
            <Link to="/about-the-science" className="underline underline-offset-2">
              How we calculate this
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
