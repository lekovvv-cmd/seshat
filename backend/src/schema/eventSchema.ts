import { z } from "zod";

export const severities = ["low", "medium", "high", "critical", "unknown"] as const;

export type Severity = (typeof severities)[number];

export type EventDefinition = {
  name: string;
  description: string;
  severity: Severity;
  component: string;
  patterns: string[];
  keywords: string[];
  examples?: {
    positive: string[];
    negative: string[];
  };
};

export type EventSchema = {
  version: string;
  events: EventDefinition[];
};

const eventNamePattern = /^[A-Z][A-Z0-9_]*$/;

export const eventDefinitionSchema = z.object({
  name: z.string().regex(eventNamePattern, "Event name must be uppercase snake case"),
  description: z.string().min(1, "Description is required"),
  severity: z.enum(severities),
  component: z.string().min(1, "Component is required"),
  patterns: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  examples: z
    .object({
      positive: z.array(z.string()).default([]),
      negative: z.array(z.string()).default([])
    })
    .optional()
    .transform((examples) =>
      examples
        ? {
            positive: examples.positive ?? [],
            negative: examples.negative ?? []
          }
        : undefined
    )
});

export const eventSchemaValidator = z
  .object({
    version: z.string().min(1, "Version is required"),
    events: z.array(eventDefinitionSchema).nonempty("Events must be a non-empty array")
  })
  .superRefine((schema, ctx) => {
    const seen = new Set<string>();
    let unknown: EventDefinition | undefined;

    for (const event of schema.events) {
      if (seen.has(event.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate event name: ${event.name}`,
          path: ["events"]
        });
      }
      seen.add(event.name);

      if (event.name === "UNKNOWN") {
        unknown = event;
      }

      if (event.name !== "UNKNOWN" && event.patterns.length === 0 && event.keywords.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${event.name} must define at least one pattern or keyword`,
          path: ["events", event.name]
        });
      }
    }

    if (!unknown) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "UNKNOWN event must exist",
        path: ["events"]
      });
      return;
    }

    if (unknown.severity !== "unknown") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "UNKNOWN must have severity unknown",
        path: ["events", "UNKNOWN", "severity"]
      });
    }

    if (unknown.component !== "unknown") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "UNKNOWN must have component unknown",
        path: ["events", "UNKNOWN", "component"]
      });
    }
  });

export function validateEventSchema(input: unknown): EventSchema {
  return eventSchemaValidator.parse(input);
}

export function getUnknownEvent(schema: EventSchema): EventDefinition {
  const event = schema.events.find((candidate) => candidate.name === "UNKNOWN");
  if (!event) {
    throw new Error("Validated schema is missing UNKNOWN");
  }
  return event;
}
