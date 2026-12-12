// Answers Gemini gave earlier in this browser, reused only when Gemini can't answer right now (its free
// daily limit runs out, or the network drops), so a rehearsed demo still works. Always shown as saved.
import { ApiError } from "../api/client";

const KEY = "climateplot.savedAnswers";
const MAX = 40;

type Store = Record<string, { at: number; answer: unknown }>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store;
  } catch {
    return {};
  }
}

const keyOf = (kind: string, input: unknown) => `${kind}:${JSON.stringify(input)}`;

export function saveAnswer(kind: string, input: unknown, answer: unknown): void {
  const store = load();
  store[keyOf(kind, input)] = { at: Date.now(), answer };
  const newest = Object.entries(store)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // Storage full or blocked: the live answer still shows, it just isn't kept.
  }
}

export function savedAnswer<T>(kind: string, input: unknown): T | null {
  return (load()[keyOf(kind, input)]?.answer as T | undefined) ?? null;
}

/** Gemini busy, out of quota, not set up, or no connection: the cases where a saved answer may stand in. */
export const geminiUnavailable = (err: unknown) =>
  err instanceof ApiError && (err.status === null || err.status === 502 || err.status === 503);

/** SHA-256 of a string, hex; keys a photo without storing it. */
export async function digest(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
