import { Server } from "node:http";
import { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { eventStore } from "../store/eventStore";

let server: Server;
let baseUrl: string;

beforeEach(async () => {
  eventStore.reset();
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  eventStore.reset();
});

describe("batch ingest API", () => {
  it("accepts multiple lines, skips empty lines, and updates stats", async () => {
    const response = await fetch(`${baseUrl}/api/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines: [
          "[billing] ERROR payment failed: provider timeout for order_id=928312",
          "",
          "[auth] WARN login failed for user_id=829100: invalid credentials"
        ]
      })
    });

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.processed).toBe(2);
    expect(payload.skipped).toBe(1);
    expect(payload.summary.byEventType.PAYMENT_PROVIDER_TIMEOUT).toBe(1);
    expect(payload.summary.byEventType.AUTH_FAILED).toBe(1);

    const statsResponse = await fetch(`${baseUrl}/api/stats`);
    const stats = await statsResponse.json();
    expect(stats.totalProcessed).toBe(2);
  });

  it("rejects too-large batches", async () => {
    const response = await fetch(`${baseUrl}/api/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines: Array.from({ length: 1001 }, (_, index) => `line ${index}`)
      })
    });

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.message).toContain("Maximum batch size is 1000 lines");
  });
});
