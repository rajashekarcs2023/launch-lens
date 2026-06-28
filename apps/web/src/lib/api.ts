/**
 * Typed fetch helpers for the LaunchLens API.
 *
 * The API base URL is read from NEXT_PUBLIC_API_URL (falls back to the local
 * dev API on :4000). Every helper is resilient: on any network/HTTP error it
 * resolves to `null` so the dashboard can render a "start the API" hint instead
 * of crashing the server component.
 */

import type {
  ApiReport,
  GoldenFlow,
  LaunchSpec,
  ReferenceFlow,
  SlackThread,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Fetch + parse JSON, returning null on any failure (no throw). */
async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // API not running, network error, bad JSON — the page shows a hint.
    return null;
  }
}

export function getSpec(): Promise<LaunchSpec | null> {
  return getJson<LaunchSpec>("/api/spec");
}

export function getReference(): Promise<ReferenceFlow | null> {
  return getJson<ReferenceFlow>("/api/reference");
}

export function getGoldenFlow(): Promise<GoldenFlow | null> {
  return getJson<GoldenFlow>("/api/golden-flow");
}

export function getReport(): Promise<ApiReport | null> {
  return getJson<ApiReport>("/api/report");
}

export function getThread(): Promise<SlackThread | null> {
  return getJson<SlackThread>("/api/thread");
}
