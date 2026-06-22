import { describe, expect, it } from "vitest";
import { classifyLog } from "../classifier/classifier";
import { parseEventSchemaFromYaml } from "../schema/loadSchema";
import fs from "node:fs";
import path from "node:path";

const schema = parseEventSchemaFromYaml(
  fs.readFileSync(path.resolve(__dirname, "../../../examples/events.yaml"), "utf8")
);

describe("classifier", () => {
  it("pattern match returns PAYMENT_PROVIDER_TIMEOUT", () => {
    const output = classifyLog(
      { logLine: "ERROR payment failed: provider timeout for order_id=928312", service: "billing" },
      schema
    );

    expect(output.result.eventType).toBe("PAYMENT_PROVIDER_TIMEOUT");
    expect(output.result.matchedBy).toBe("pattern");
  });

  it("keyword match returns AUTH_FAILED", () => {
    const output = classifyLog(
      { logLine: "[auth] WARN auth credentials failed for user_id=123456" },
      schema
    );

    expect(output.result.eventType).toBe("AUTH_FAILED");
    expect(output.result.matchedBy).toBe("keywords");
  });

  it("HTTP 500 returns HTTP_5XX", () => {
    const output = classifyLog({ logLine: "[api] ERROR HTTP/1.1 500 while proxying request" }, schema);

    expect(output.result.eventType).toBe("HTTP_5XX");
    expect(output.result.matchedBy).toBe("status_code");
  });

  it("unknown normal info log returns UNKNOWN", () => {
    const output = classifyLog({ logLine: "[worker] INFO nightly job completed successfully" }, schema);

    expect(output.result.eventType).toBe("UNKNOWN");
    expect(output.result.confidence).toBe(0);
  });

  it("classification is deterministic for the same input", () => {
    const first = classifyLog({ logLine: "[gateway] WARN too many requests status=429" }, schema).result;
    const second = classifyLog({ logLine: "[gateway] WARN too many requests status=429" }, schema).result;

    expect({
      eventType: first.eventType,
      severity: first.severity,
      component: first.component,
      service: first.service,
      confidence: first.confidence,
      matchedBy: first.matchedBy,
      sanitizedLog: first.sanitizedLog
    }).toEqual({
      eventType: second.eventType,
      severity: second.severity,
      component: second.component,
      service: second.service,
      confidence: second.confidence,
      matchedBy: second.matchedBy,
      sanitizedLog: second.sanitizedLog
    });
  });
});
