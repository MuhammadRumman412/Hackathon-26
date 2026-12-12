import type {
  BillReading,
  BillRequest,
  ChatRequest,
  ChatResponse,
  CompareCitiesResponse,
  Meta,
  ParetoResponse,
  RecommendRequest,
  RecommendResponse,
  RevisionRequest,
  RevisionResponse,
} from "./types";

const BASE = (import.meta.env.VITE_API_BASE ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError("The planning service can't be reached. Check your connection and try again.", null);
  }
  if (!res.ok) {
    throw new ApiError(await errorMessage(res), res.status);
  }
  return (await res.json()) as T;
}

async function errorMessage(res: Response): Promise<string> {
  if (res.status === 422) {
    try {
      const body = (await res.json()) as { detail?: { msg?: string }[] | string };
      if (typeof body.detail === "string") return body.detail;
      // Pydantic prefixes model checks with "Value error, ".
      const first = body.detail?.[0]?.msg?.replace(/^Value error, /, "");
      if (first) return first.endsWith(".") ? first : `${first}.`;
    } catch {
      // Fall through to the generic message.
    }
    return "The plan details weren't accepted. Go back and check each step.";
  }
  if (res.status === 413 || res.status === 502 || res.status === 503) {
    // Gemini routes explain their own failures (photo too big, no key, rate limit) in `detail`.
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") return body.detail;
    } catch {
      // Fall through to the generic message.
    }
  }
  if (res.status >= 500 || res.status === 404) {
    return "The planning service isn't answering right now. Try again in a minute.";
  }
  return `The planning service returned an error (${res.status}).`;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

/** Query string from the defined entries only. */
function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) q.set(key, String(value));
  }
  return q.toString();
}

export const getMeta = () => request<Meta>("/meta");

export const recommend = (body: RecommendRequest) => post<RecommendResponse>("/recommend", body);

/** The same plan in every city (new builds only). */
export const compareCities = (body: Omit<RecommendRequest, "station" | "mode" | "current_wwr">) =>
  post<CompareCitiesResponse>("/compare-cities", body);

export const previewRevision = (body: RevisionRequest) => post<RevisionResponse>("/revisions/preview", body);

export const pareto = (r: RecommendRequest) =>
  request<ParetoResponse>(
    `/pareto?${query({
      station: r.station,
      behaviour: r.behaviour,
      mode: r.mode,
      plot_facing: r.plot_facing,
      current_wwr: r.current_wwr,
      cop_cool: r.cop_cool,
      include_ac_choice: r.include_ac_choice,
      include_pv: r.include_pv,
      tariff_pkr_per_kwh: r.tariff_pkr_per_kwh,
      buyback_pkr_per_kwh: r.buyback_pkr_per_kwh,
      bill_yearly_kwh: r.bill_yearly_kwh,
    })}`,
  );

export const chat = (body: ChatRequest) => post<ChatResponse>("/agent/chat", body);

export const readBill = (body: BillRequest) => post<BillReading>("/agent/read-bill", body);
