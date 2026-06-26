import { RuntimeConfigStatus } from "./types";
import { hasAdminToken } from "./api/client";

export function writeBlockedReason(status: RuntimeConfigStatus | null): string | null {
  if (!status) return null;
  if (status.security.read_only || status.security.ui_mode === "read_only") {
    return "Runtime is in read_only mode. Mutating actions are disabled.";
  }
  if (status.security.ingest_token_enabled && !hasAdminToken()) {
    return "Admin token required for runtime write actions.";
  }
  return null;
}

export function securityBadgeLabel(status: RuntimeConfigStatus | null): string {
  if (!status) return "Security: loading";
  if (status.security.ingest_token_enabled) {
    return `Security: ${status.security.ui_mode} / token`;
  }
  return `Security: ${status.security.ui_mode}`;
}

export function securityTone(status: RuntimeConfigStatus | null): "success" | "warning" | "danger" | "info" | "neutral" | "unknown" {
  if (!status) return "unknown";
  if (status.security.read_only) return "info";
  if (status.security.ingest_token_enabled && status.security.ingest_token_value_set) return "success";
  if (status.security.admin && !status.security.ingest_token_enabled) return "danger";
  if (status.security.ui_mode === "local_dev") return "warning";
  return "neutral";
}
