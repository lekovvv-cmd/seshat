import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateSchemaFile } from "../cli/commands/schema";

describe("CLI schema validation", () => {
  it("valid schema exits success semantics", () => {
    const result = validateSchemaFile(path.resolve(__dirname, "../../../examples/events.yaml"));

    expect(result.ok).toBe(true);
    expect(result.output).toContain("Schema valid");
    expect(result.output).toContain("UNKNOWN: present");
  });

  it("invalid schema exits failure semantics", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "seshat-schema-"));
    const filePath = path.join(tempDir, "events.yaml");
    fs.writeFileSync(
      filePath,
      `
version: "0.1.0"
events:
  - name: auth_failed
    description: Invalid event
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
`
    );

    const result = validateSchemaFile(filePath);

    expect(result.ok).toBe(false);
    expect(result.output).toContain("Schema invalid");
    expect(result.output).toContain("UNKNOWN event must exist");
  });
});
