import {
  ClassifyResponse,
  ClassificationResult,

  EventSchema,
  HealthResponse,
  IngestResponse,
  SchemaQualityReport,
  SchemaLintResult,
  CreateSourceRequest,
  RuntimeConfigStatus,
  Source,
  SourcesResponse,
  Stats
} from "../types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";
const ADMIN_TOKEN_STORAGE_KEY = "seshat_admin_token";

type RequestOptions = {
  auth?: boolean;
};

function sessionStorageSafe(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function hasAdminToken(): boolean {
  return Boolean(sessionStorageSafe()?.getItem(ADMIN_TOKEN_STORAGE_KEY));
}

export function saveAdminToken(token: string) {
  const trimmed = token.trim();
  if (trimmed) {
    sessionStorageSafe()?.setItem(ADMIN_TOKEN_STORAGE_KEY, trimmed);
    window.dispatchEvent(new Event("seshat-admin-token-changed"));
  }
}

export function clearAdminToken() {
  sessionStorageSafe()?.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  window.dispatchEvent(new Event("seshat-admin-token-changed"));
}

function authHeaders(enabled?: boolean): Record<string, string> {
  if (!enabled) return {};
  const token = sessionStorageSafe()?.getItem(ADMIN_TOKEN_STORAGE_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function request<T>(path: string, init?: RequestInit, options?: RequestOptions): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...authHeaders(options?.auth),
      ...(init?.headers ?? {})
    }
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "error" in payload && typeof (payload as { error?: { message?: unknown } }).error?.message === "string"
        ? String((payload as { error: { message: string } }).error.message)
        : typeof payload === "object" && payload && "message" in payload
          ? String((payload as { message: unknown }).message)
          : `Request failed with HTTP ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export type EventPage = {
  events: ClassificationResult[];
  snapshot: string;
  nextCursor?: string;
  matching: number;
  retained: number;
  evicted: number;
  searched: number;
  services: string[] | null;
  types: string[] | null;
  start: number;
  end: number;
  summary: import("../utils/monitoring").Summary & {
    byType: Record<string, number>;
    bySeverity: Record<string, number>;
  };
};

export function eventStream() {
  return new EventSource(API_BASE_URL + "/api/events/stream");
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>("/health", { signal });
}

export function getStats(signal?: AbortSignal): Promise<Stats> {
  return request<Stats>("/api/stats", { signal });
}

export function queryEvents(params: URLSearchParams, signal: AbortSignal) {
  return request<EventPage>("/api/events?" + params, { signal });
}

type Revision = { revision: string; yaml: string; schema: EventSchema; canRollback: boolean };

export function getRevision() {
  return request<Revision>("/api/schema/revision");
}

export function updateSchema(revision: string, yaml: string, rollback = false) {
  return request<Revision>(rollback ? "/api/schema/rollback" : "/api/schema", {
    method: rollback ? "POST" : "PUT",
    body: JSON.stringify(rollback ? { revision } : { revision, yaml })
  }, { auth: true });
}

export function compareSchema(revision: string, yaml: string) {
  return request<{lint: SchemaLintResult; rows: {example: string; active: string; draft: string}[]}>("/api/schema/compare", {
    method: "POST", body: JSON.stringify({revision, yaml})
  });
}

export function getSchemaQuality(signal?: AbortSignal): Promise<SchemaQualityReport> {
  return request<SchemaQualityReport>("/api/schema/quality", { signal });
}

export function evaluateLog(logLine: string, service?: string): Promise<ClassifyResponse> {
  return request<ClassifyResponse>("/api/evaluate", {
    method: "POST",
    body: JSON.stringify({ logLine, service })
  });
}

export function ingestLogs(lines: string[], service?: string): Promise<IngestResponse> {
  return request<IngestResponse>("/api/ingest", {
    method: "POST",
    body: JSON.stringify({ service, lines })
  }, { auth: true });
}

export function getSources(signal?: AbortSignal): Promise<SourcesResponse> {
  return request<SourcesResponse>("/api/sources", { signal });
}

export function getConfigStatus(signal?: AbortSignal): Promise<RuntimeConfigStatus> {
  return request<RuntimeConfigStatus>("/api/runtime/config", { signal });
}

export async function createSource(payload: CreateSourceRequest): Promise<Source> {
  const response = await request<{ source: Source }>("/api/sources", {
    method: "POST",
    body: JSON.stringify(payload)
  }, { auth: true });
  return response.source;
}

export async function startSource(id: string): Promise<Source> {
  const response = await request<{ source: Source }>(`/api/sources/${id}/start`, {
    method: "POST",
    body: JSON.stringify({})
  }, { auth: true });
  return response.source;
}

export async function stopSource(id: string): Promise<Source> {
  const response = await request<{ source: Source }>(`/api/sources/${id}/stop`, {
    method: "POST",
    body: JSON.stringify({})
  }, { auth: true });
  return response.source;
}

export function deleteSource(id: string): Promise<{ ok: true; message: string }> {
  return request<{ ok: true; message: string }>(`/api/sources/${id}`, {
    method: "DELETE"
  }, { auth: true });
}

export function loadDemo(): Promise<{ processed: number; stats: Stats; results: ClassificationResult[] }> {
  return request("/api/demo/load", { method: "POST", body: JSON.stringify({}) }, { auth: true });
}

export function resetDemo(): Promise<{ ok: true; message: string; stats: Stats }> {
  return request("/api/demo/reset", { method: "POST", body: JSON.stringify({}) }, { auth: true });
}

export async function getMetrics(path: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${API_BASE_URL}${path}`, { signal });
  if (!response.ok) {
    throw new Error(`Request failed with HTTP ${response.status}`);
  }
  return response.text();
}

export type UnknownGroup = { pattern: string; service: string; example: string; count: number };
export function getUnknowns(query: {snapshot: string; offset: number}, signal: AbortSignal) {
  const params = new URLSearchParams({snapshot: query.snapshot, offset: String(query.offset)});
  return request<{groups: UnknownGroup[]; count: number; snapshot: string}>("/api/unknowns?" + params, { signal });
}
