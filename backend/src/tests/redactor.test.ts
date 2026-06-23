import { describe, expect, it } from "vitest";
import { redactLog } from "../redaction/redactor";

describe("redactor", () => {
  it("redacts email", () => {
    const result = redactLog("user demo@example.com failed login");

    expect(result.sanitized).toContain("[REDACTED_EMAIL]");
    expect(result.counts.email).toBe(1);
  });

  it("redacts Bearer token", () => {
    const result = redactLog("Authorization: Bearer abcdef123456");

    expect(result.sanitized).toBe("Authorization: Bearer [REDACTED_TOKEN]");
    expect(result.counts.token).toBe(1);
  });

  it("redacts order_id", () => {
    const result = redactLog("order_id=928312 failed");

    expect(result.sanitized).toContain("order_id=[REDACTED_ID]");
    expect(result.sanitized).not.toContain("928312");
  });

  it("redacts user_id", () => {
    const result = redactLog("user_id=771923 login failed");

    expect(result.sanitized).toContain("user_id=[REDACTED_ID]");
    expect(result.sanitized).not.toContain("771923");
  });

  it("redacts UUID", () => {
    const result = redactLog("request_id=2ff6b9fe-14b1-4f2a-b278-b38f6c7e8a11");

    expect(result.sanitized).toContain("request_id=[REDACTED_ID]");
    expect(result.sanitized).not.toContain("2ff6b9fe");
    expect(result.counts.uuid).toBe(1);
  });

  it("does not leak sensitive value in sanitized log", () => {
    const result = redactLog("api_key=abc password=qwerty token=session-token email=demo@example.com");

    expect(result.sanitized).not.toContain("abc");
    expect(result.sanitized).not.toContain("qwerty");
    expect(result.sanitized).not.toContain("session-token");
    expect(result.sanitized).not.toContain("demo@example.com");
  });

  it("redacts IP addresses", () => {
    const result = redactLog("gateway request client_ip=203.0.113.42 upstream 10.10.0.12");

    expect(result.sanitized).toContain("client_ip=[REDACTED_IP]");
    expect(result.sanitized).toContain("[REDACTED_IP]");
    expect(result.sanitized).not.toContain("203.0.113.42");
    expect(result.sanitized).not.toContain("10.10.0.12");
    expect(result.counts.ip).toBe(2);
  });
});
