import { describe, expect, it } from "vitest";
import { parseEventSchemaFromYaml } from "../schema/loadSchema";

const validSchema = `
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: medium
    component: auth
    patterns:
      - "login failed"
    keywords:
      - "login"
      - "failed"
  - name: UNKNOWN
    description: Unknown event
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`;

describe("schema validation", () => {
  it("valid schema passes", () => {
    const schema = parseEventSchemaFromYaml(validSchema);

    expect(schema.events).toHaveLength(2);
  });

  it("schema without UNKNOWN fails", () => {
    expect(() =>
      parseEventSchemaFromYaml(`
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
`)
    ).toThrow(/UNKNOWN/);
  });

  it("duplicate event names fail", () => {
    expect(() =>
      parseEventSchemaFromYaml(`
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
  - name: AUTH_FAILED
    description: Duplicate
    severity: medium
    component: auth
    patterns: ["auth failed"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`)
    ).toThrow(/Duplicate event name/);
  });

  it("invalid severity fails", () => {
    expect(() =>
      parseEventSchemaFromYaml(`
version: "0.1.0"
events:
  - name: AUTH_FAILED
    description: Failed login
    severity: major
    component: auth
    patterns: ["login failed"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`)
    ).toThrow();
  });

  it("lowercase event name fails", () => {
    expect(() =>
      parseEventSchemaFromYaml(`
version: "0.1.0"
events:
  - name: auth_failed
    description: Failed login
    severity: medium
    component: auth
    patterns: ["login failed"]
    keywords: []
  - name: UNKNOWN
    description: Unknown
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
`)
    ).toThrow(/uppercase snake case/);
  });
});
