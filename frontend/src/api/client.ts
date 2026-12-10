import type { ChatRequest, ChatResponse, Meta, ParetoResponse, RecommendRequest, RecommendResponse } from "./types";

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
      const first = body.detail?.[0]?.msg;
      if (first) return `The plan details weren't accepted: ${first}`;
    } catch {
      // Fall through to the generic message.
    }
    return "The plan details weren't accepted. Go back and check each step.";
  }
  if (res.status >= 500 || res.status === 404) {
    return "The planning service isn't answering right now. Try again in a minute.";
  }
  return `The planning service returned an error (${res.status}).`;
}

export const getMeta = () => request<Meta>("/meta");

export const recommend = (body: RecommendRequest) =>
  request<RecommendResponse>("/recommend", { method: "POST", body: JSON.stringify(body) });

export const pareto = (station: string, behaviour: string, mode: string) =>
  request<ParetoResponse>(`/pareto?${new URLSearchParams({ station, behaviour, mode })}`);

export const geometry = (designKey: string) => request<unknown>(`/geometry/${encodeURIComponent(designKey)}`);

export const chat = (body: ChatRequest) =>
  request<ChatResponse>("/agent/chat", { method: "POST", body: JSON.stringify(body) });
