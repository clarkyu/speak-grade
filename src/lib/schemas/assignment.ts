import { z } from "zod";
import { rubricSchema } from "./rubric";

// What Claude must return when generating an assignment.
export const generatedAssignmentSchema = z.object({
  title: z.string(),
  description: z.string(),
  questions: z
    .array(
      z.object({
        prompt: z.string(),
        instructions: z.string(),
        referenceText: z.string().nullable(),
      })
    )
    .min(1),
  rubric: rubricSchema,
});

export type GeneratedAssignment = z.infer<typeof generatedAssignmentSchema>;

export const generatedQuestionSchema = generatedAssignmentSchema.shape.questions.element;
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

const rubricJson = {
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
          name: { type: "string" },
          weight: { type: "number" },
          levels: {
            type: "array",
            items: {
              type: "object",
              properties: {
                score: { type: "number" },
                descriptor: { type: "string" },
              },
              required: ["score", "descriptor"],
              additionalProperties: false,
            },
          },
        },
        required: ["key", "name", "weight", "levels"],
        additionalProperties: false,
      },
    },
    totalPoints: { type: "number" },
  },
  required: ["criteria", "totalPoints"],
  additionalProperties: false,
} as const;

const questionJson = {
  type: "object",
  properties: {
    prompt: { type: "string" },
    instructions: { type: "string" },
    referenceText: { type: ["string", "null"] },
  },
  required: ["prompt", "instructions", "referenceText"],
  additionalProperties: false,
} as const;

export const generatedAssignmentJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    questions: { type: "array", items: questionJson },
    rubric: rubricJson,
  },
  required: ["title", "description", "questions", "rubric"],
  additionalProperties: false,
} as const;

export const generatedQuestionJsonSchema = questionJson;
