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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "message" in payload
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

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export function getStats(): Promise<Stats> {
  return request<Stats>("/api/stats");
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
  });
}

export function getSchemaQuality(): Promise<SchemaQualityReport> {
  return request<SchemaQualityReport>("/api/schema/quality");
}

export function classifyLog(logLine: string, service?: string): Promise<ClassifyResponse> {
  return request<ClassifyResponse>("/api/classify", {
    method: "POST",
    body: JSON.stringify({ logLine, service })
  });
}

export function ingestLogs(lines: string[], service?: string): Promise<IngestResponse> {
  return request<IngestResponse>("/api/ingest", {
    method: "POST",
    body: JSON.stringify({ service, lines })
  });
}

export function getSources(): Promise<SourcesResponse> {
  return request<SourcesResponse>("/api/sources");
}

export function getConfigStatus(): Promise<RuntimeConfigStatus> {
  return request<RuntimeConfigStatus>("/api/runtime/config");
}

export async function createSource(payload: CreateSourceRequest): Promise<Source> {
  const response = await request<{ source: Source }>("/api/sources", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  return response.source;
}

export async function startSource(id: string): Promise<Source> {
  const response = await request<{ source: Source }>(`/api/sources/${id}/start`, {
    method: "POST",
    body: JSON.stringify({})
  });
  return response.source;
}

export async function stopSource(id: string): Promise<Source> {
  const response = await request<{ source: Source }>(`/api/sources/${id}/stop`, {
    method: "POST",
    body: JSON.stringify({})
  });
  return response.source;
}

export function deleteSource(id: string): Promise<{ ok: true; message: string }> {
  return request<{ ok: true; message: string }>(`/api/sources/${id}`, {
    method: "DELETE"
  });
}

export function loadDemo(): Promise<{ processed: number; stats: Stats; results: ClassificationResult[] }> {
  return request("/api/demo/load", { method: "POST", body: JSON.stringify({}) });
}

export function resetDemo(): Promise<{ ok: true; message: string; stats: Stats }> {
  return request("/api/demo/reset", { method: "POST", body: JSON.stringify({}) });
}

export async function getMetrics(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/metrics`);
  if (!response.ok) {
    throw new Error(`Request failed with HTTP ${response.status}`);
  }
  return response.text();
}
