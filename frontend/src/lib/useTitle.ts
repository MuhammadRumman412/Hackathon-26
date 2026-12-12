import { useEffect } from "react";

/** The landing page's title, from index.html. */
const HOME_TITLE = document.title;

/**
 * Sets the tab title for the page: `"<page> | Climate Plot"`, or the landing title when `page` is null.
 * Leaving the page puts the landing title back, so a page without its own title never shows a stale one.
 */
export function useTitle(page: string | null) {
  useEffect(() => {
    document.title = page ? `${page} | Climate Plot` : HOME_TITLE;
    return () => {
      document.title = HOME_TITLE;
    };
  }, [page]);
}
