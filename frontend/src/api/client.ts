import {
  ClassifyResponse,
  ClassificationResult,
  EventFilters,
  EventSchema,
  HealthResponse,
  IngestResponse,
  SchemaQualityReport,
  SchemaUpdateResponse,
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

async function request<T>(path: string, init?: RequestInit, options?: RequestOptions): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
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

function queryString(filters: EventFilters): string {
  const params = new URLSearchParams();
  if (filters.eventType) params.set("eventType", filters.eventType);
  if (filters.service) params.set("service", filters.service);
  if (filters.severity) params.set("severity", filters.severity);
  if (filters.limit) params.set("limit", String(filters.limit));
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>("/health", { signal });
}

export function getStats(signal?: AbortSignal): Promise<Stats> {
  return request<Stats>("/api/stats", { signal });
}

export async function getEvents(filters: EventFilters = {}): Promise<ClassificationResult[]> {
  const response = await request<{ events: ClassificationResult[] }>(`/api/events${queryString(filters)}`);
  return response.events;
}

export function getSchema(): Promise<EventSchema> {
  return request<EventSchema>("/api/schema");
}

export async function getRawSchema(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/schema/raw`);
  if (!response.ok) {
    throw new Error(`Request failed with HTTP ${response.status}`);
  }
  return response.text();
}

export function updateSchema(yaml: string): Promise<SchemaUpdateResponse> {
  return request<SchemaUpdateResponse>("/api/schema", {
    method: "PUT",
    body: JSON.stringify({ yaml })
  }, { auth: true });
}

export function getSchemaQuality(): Promise<SchemaQualityReport> {
  return request<SchemaQualityReport>("/api/schema/quality");
}

export function classifyLog(logLine: string, service?: string): Promise<ClassifyResponse> {
  return request<ClassifyResponse>("/api/classify", {
    method: "POST",
    body: JSON.stringify({ logLine, service })
  }, { auth: true });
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
