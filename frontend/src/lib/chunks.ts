// The site's lazily loaded parts, in one place so `lazy()` and the idle prefetch use the same import.
//
// Each deploy renames these files (content hashes) and deletes the old ones. A tab opened before a
// deploy that asks for an old name gets the index page back instead of JavaScript, and the import
// fails. Two defences: fetch them early, while their names are still current (`prefetchChunks`),
// and reload the page when an import fails because a newer build is out (`reloadOnStaleBuild`).

export const loadHouseScene = () => import("../components/house3d/HouseScene");
export const loadPassiveScene = () => import("../components/passive/PassiveScene");
export const loadPlotMap = () => import("../components/PlotMap");
export const loadWalkthrough = () => import("../components/walkthrough/Walkthrough");

/** Load the parts every visitor is likely to open, once the first page has settled. */
export function prefetchChunks() {
  const run = () => {
    for (const load of [loadHouseScene, loadPassiveScene, loadWalkthrough, loadPlotMap]) {
      // A failed prefetch is harmless: the real import tries again and is covered by the reload.
      load().catch(() => undefined);
    }
  };
  const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 2000));
  window.addEventListener("load", () => idle(run, { timeout: 5000 }), { once: true });
}

const RELOADED_AT = "climateplot:stale-build-reload";
/** A second failure this soon after a reload means the new build is broken too: stop, don't loop. */
const LOOP_GUARD_MS = 30_000;

const MAIN_SCRIPT = /<script[^>]*type="module"[^>]*src="([^"]+)"/;

/** True when the server's index page now loads a different main script than this tab runs. */
async function newBuildIsOut() {
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  if (!running) return false;
  try {
    const html = await (await fetch("/", { cache: "no-store" })).text();
    const latest = MAIN_SCRIPT.exec(html)?.[1];
    return latest !== undefined && new URL(latest, window.location.href).href !== running;
  } catch {
    // Offline or the server is down: a reload would only show the browser's error page.
    return false;
  }
}

let checking = false;

/**
 * Vite fires `vite:preloadError` when a lazy import (or its CSS) fails to load. When that is
 * because a newer build is out, reload once to pick it up; the URL keeps the page's state.
 */
export function reloadOnStaleBuild() {
  window.addEventListener("vite:preloadError", () => {
    if (checking) return;
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (Date.now() - last < LOOP_GUARD_MS) return;
    checking = true;
    void newBuildIsOut().then((stale) => {
      checking = false;
      if (!stale) return;
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      window.location.reload();
    });
  });
}
