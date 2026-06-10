import { z } from "zod";

// The five fixed criterion keys used by both AI generation and grading.
export const CRITERION_KEYS = [
  "content_relevance",
  "grammar",
  "vocabulary",
  "fluency",
  "coherence",
] as const;

export const criterionKeySchema = z.enum(CRITERION_KEYS);
export type CriterionKey = z.infer<typeof criterionKeySchema>;

export const rubricLevelSchema = z.object({
  score: z.number(),
  descriptor: z.string(),
});

export const rubricCriterionSchema = z.object({
  key: criterionKeySchema,
  name: z.string(),
  weight: z.number().min(0).max(1),
  levels: z.array(rubricLevelSchema).min(2),
});

export const rubricSchema = z.object({
  criteria: z.array(rubricCriterionSchema).min(1),
  totalPoints: z.number().positive(),
});

export type Rubric = z.infer<typeof rubricSchema>;

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  content_relevance: "内容相关性",
  grammar: "语法",
  vocabulary: "词汇",
  fluency: "流利度",
  coherence: "连贯性",
};
