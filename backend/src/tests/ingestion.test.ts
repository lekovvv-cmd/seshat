import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ingestFile } from "../ingestion/ingestFile";
import { ingestLines } from "../ingestion/ingestLines";
import { parseEventSchemaFromYaml } from "../schema/loadSchema";
import { EventStore } from "../store/eventStore";

const schema = parseEventSchemaFromYaml(fs.readFileSync(path.resolve(__dirname, "../../../examples/events.yaml"), "utf8"));

describe("ingestion", () => {
  it("reads lines from file, ignores empty lines, and classifies expected events", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "seshat-ingest-"));
    const filePath = path.join(tempDir, "logs.txt");
    fs.writeFileSync(
      filePath,
      [
        "[billing] ERROR payment failed: provider timeout for order_id=928312",
        "",
        "[auth] WARN login failed for user_id=829100: invalid credentials"
      ].join("\n")
    );

    const store = new EventStore();
    const result = ingestFile(filePath, schema, store);

    expect(result.processed).toBe(2);
    expect(result.skipped).toBe(1);
    expect(result.results.map((event) => event.eventType)).toEqual(["PAYMENT_PROVIDER_TIMEOUT", "AUTH_FAILED"]);
    expect(result.results[0].sanitizedLog).toContain("order_id=[REDACTED_ID]");
    expect(result.results[1].sanitizedLog).toContain("user_id=[REDACTED_ID]");
  });

  it("ingests stdin-style lines through shared line ingestion", () => {
    const store = new EventStore();
    const result = ingestLines({
      lines: [
        "[api] ERROR HTTP/1.1 500 while proxying request",
        "   ",
        "[worker] INFO nightly job completed successfully"
      ],
      schema,
      store
    });

    expect(result.processed).toBe(2);
    expect(result.skipped).toBe(1);
    expect(result.summary.byEventType.HTTP_5XX).toBe(1);
    expect(result.summary.byEventType.UNKNOWN).toBe(1);
    expect(store.getStats().totalProcessed).toBe(2);
  });

  it("redacts payment-oriented identifiers during ingestion", () => {
    const store = new EventStore();
    const result = ingestLines({
      lines: ["[billing] INFO payment event payment_id=pay_123456 customer_id=555666 refund_id=777888"],
      schema,
      store
    });

    expect(result.results[0].sanitizedLog).toContain("payment_id=[REDACTED_ID]");
    expect(result.results[0].sanitizedLog).toContain("customer_id=[REDACTED_ID]");
    expect(result.results[0].sanitizedLog).toContain("refund_id=[REDACTED_ID]");
    expect(result.results[0].sanitizedLog).not.toContain("555666");
  });
});
