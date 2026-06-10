import { z } from "zod";
import { criterionKeySchema } from "./rubric";

// What Claude must return when grading one answer. Structured outputs cannot
// express numeric bounds, so scores are clamped/validated here in code.
export const gradingResultSchema = z.object({
  criteria: z
    .array(
      z.object({
        key: criterionKeySchema,
        score: z.number(),
        maxScore: z.number(),
        comment: z.string(),
        evidence: z.array(z.string()),
      })
    )
    .min(1),
  totalScore: z.number(),
  overallFeedback: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  flags: z.object({
    offTopic: z.boolean(),
    tooShort: z.boolean(),
    unintelligible: z.boolean(),
  }),
  confidence: z.enum(["high", "medium", "low"]),
});

export type GradingResult = z.infer<typeof gradingResultSchema>;

// JSON Schema handed to Claude via output_config.format.
// Every object must set additionalProperties:false and list all keys as required.
export const gradingJsonSchema = {
  type: "object",
  properties: {
    criteria: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: {
            type: "string",
            enum: [
              "content_relevance",
              "grammar",
              "vocabulary",
              "fluency",
              "coherence",
            ],
          },
          score: { type: "number" },
          maxScore: { type: "number" },
          comment: { type: "string" },
          evidence: { type: "array", items: { type: "string" } },
        },
        required: ["key", "score", "maxScore", "comment", "evidence"],
        additionalProperties: false,
      },
    },
    totalScore: { type: "number" },
    overallFeedback: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    improvements: { type: "array", items: { type: "string" } },
    flags: {
      type: "object",
      properties: {
        offTopic: { type: "boolean" },
        tooShort: { type: "boolean" },
        unintelligible: { type: "boolean" },
      },
      required: ["offTopic", "tooShort", "unintelligible"],
      additionalProperties: false,
    },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: [
    "criteria",
    "totalScore",
    "overallFeedback",
    "strengths",
    "improvements",
    "flags",
    "confidence",
  ],
  additionalProperties: false,
} as const;
