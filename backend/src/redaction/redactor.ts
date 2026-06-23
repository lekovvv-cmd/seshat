export type RedactionCounts = {
  email: number;
  token: number;
  uuid: number;
  id: number;
  ip: number;
  secret: number;
};

export type RedactionResult = {
  sanitized: string;
  counts: RedactionCounts;
};

const emptyCounts = (): RedactionCounts => ({
  email: 0,
  token: 0,
  uuid: 0,
  id: 0,
  ip: 0,
  secret: 0
});

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function replaceWithCount(
  input: string,
  pattern: RegExp,
  replacer: string | ((match: string, ...args: string[]) => string),
  onMatch: (match: string, groups: string[]) => void
): string {
  return input.replace(pattern, (match: string, ...args: string[]) => {
    const groups = args.slice(0, -2).map(String);
    onMatch(match, groups);
    return typeof replacer === "function" ? replacer(match, ...groups) : replacer;
  });
}

export function redactLog(input: string): RedactionResult {
  const counts = emptyCounts();
  let sanitized = input;

  sanitized = replaceWithCount(
    sanitized,
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    "[REDACTED_EMAIL]",
    () => {
      counts.email += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
    "Bearer [REDACTED_TOKEN]",
    () => {
      counts.token += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b(token)=([^\s&]+)/gi,
    (_match, key) => `${key}=[REDACTED_TOKEN]`,
    () => {
      counts.token += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b(api_key|password|secret)=([^\s&]+)/gi,
    (_match, key) => `${key}=[REDACTED_SECRET]`,
    () => {
      counts.secret += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b(user_id|order_id|request_id|payment_id|refund_id|customer_id)=([^\s&]+)/gi,
    (_match, key) => `${key}=[REDACTED_ID]`,
    (_match, groups) => {
      const value = groups[1] ?? "";
      counts.id += 1;
      if (uuidPattern.test(value)) {
        counts.uuid += 1;
      }
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b(client_ip|source_ip|remote_ip|ip)=((?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))\b/gi,
    (_match, key) => `${key}=[REDACTED_IP]`,
    () => {
      counts.ip += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
    "[REDACTED_IP]",
    () => {
      counts.ip += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi,
    "[REDACTED_UUID]",
    () => {
      counts.uuid += 1;
    }
  );

  sanitized = replaceWithCount(
    sanitized,
    /\b\d{6,}\b/g,
    "[REDACTED_ID]",
    () => {
      counts.id += 1;
    }
  );

  return { sanitized, counts };
}

export function mergeRedactionCounts(left: RedactionCounts, right: RedactionCounts): RedactionCounts {
  return {
    email: left.email + right.email,
    token: left.token + right.token,
    uuid: left.uuid + right.uuid,
    id: left.id + right.id,
    ip: left.ip + right.ip,
    secret: left.secret + right.secret
  };
}
