import { z } from "zod";
import type { GradingResult } from "@/lib/schemas/grading";

/** One per-criterion score entry as persisted in AiGrading.scores. */
export type CriterionScore = GradingResult["criteria"][number];

const flagsSchema = z
  .object({
    offTopic: z.boolean().catch(false),
    tooShort: z.boolean().catch(false),
    unintelligible: z.boolean().catch(false),
  })
  .catch({ offTopic: false, tooShort: false, unintelligible: false });

const stringListSchema = z.array(z.string()).catch([]);

/** Tolerant readers for Json columns — never throw on malformed data. */
export function parseFlags(value: unknown) {
  return flagsSchema.parse(value ?? {});
}

export function parseStringList(value: unknown): string[] {
  return stringListSchema.parse(value ?? []);
}

export function parseCriterionScores(value: unknown): CriterionScore[] {
  return Array.isArray(value) ? (value as CriterionScore[]) : [];
}

/** Sum of AI per-answer scores. The single definition used by actions and pages. */
export function aiTotalOf(
  answers: { grading: { totalScore: number } | null }[]
): number {
  return answers.reduce((sum, a) => sum + (a.grading?.totalScore ?? 0), 0);
}

/** True when a grading should be prioritized for teacher review. */
export function needsAttention(grading: {
  flags: unknown;
  confidence: string;
} | null): boolean {
  if (!grading) return false;
  const flags = parseFlags(grading.flags);
  return (
    flags.offTopic || flags.tooShort || flags.unintelligible || grading.confidence === "low"
  );
}
