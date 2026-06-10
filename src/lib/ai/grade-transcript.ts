import { anthropic, GRADING_MODEL, firstText, isMockAi } from "./anthropic";
import { gradingResultSchema, gradingJsonSchema, type GradingResult } from "@/lib/schemas/grading";
import type { Rubric } from "@/lib/schemas/rubric";
import type { AsrResult } from "./asr/provider";
import { speechMetrics } from "./asr/provider";

export const PROMPT_VERSION = "grade-v1";

export interface GradeInput {
  language: string;
  feedbackLanguage: string;
  gradeLevel: string | null;
  rubric: Rubric;
  questionPrompt: string;
  questionInstructions: string;
  referenceText: string | null;
  questionPoints: number;
  asr: AsrResult;
}

function buildSystemPrompt(input: GradeInput): string {
  return [
    `You are an experienced oral language examiner grading a spoken response by a student.`,
    `Target language: ${input.language}. Student grade level: ${input.gradeLevel ?? "unspecified"}.`,
    ``,
    `Grade strictly against this rubric (JSON). Use the level descriptors as scoring anchors so identical performances get identical scores:`,
    JSON.stringify(input.rubric),
    ``,
    `Scoring discipline:`,
    `- Judge ONLY what is in the transcript. Never invent content the student did not say.`,
    `- The transcript comes from automatic speech recognition. Words with low confidence may be mis-transcribed — do NOT count them as grammar or vocabulary errors.`,
    `- If the response is blank, extremely short, or clearly off-topic, set the corresponding flag to true instead of forcing a normal score, and score conservatively.`,
    `- Use the provided objective speech metrics (duration, words per minute, long pauses) as anchors for the fluency criterion.`,
    `- Per-criterion score must be between 0 and that criterion's maxScore. totalScore is the weighted sum scaled to the question's max points: ${input.questionPoints}.`,
    `- Write all comments and feedback in ${input.feedbackLanguage}, addressed directly to the student, encouraging but specific. Quote the student's own words in "evidence".`,
  ].join("\n");
}

function buildUserPrompt(input: GradeInput): string {
  const metrics = speechMetrics(input.asr);
  return [
    `## Question`,
    input.questionPrompt,
    input.questionInstructions ? `\n## Instructions\n${input.questionInstructions}` : "",
    input.referenceText ? `\n## Reference text (read-aloud target)\n${input.referenceText}` : "",
    `\n## Student transcript (from ASR)`,
    input.asr.transcript || "(empty)",
    `\n## Objective speech metrics`,
    JSON.stringify(metrics),
  ].join("\n");
}

function clampResult(result: GradingResult, input: GradeInput): GradingResult {
  const criteria = result.criteria.map((c) => ({
    ...c,
    score: Math.min(Math.max(c.score, 0), c.maxScore),
  }));
  const totalScore = Math.min(Math.max(result.totalScore, 0), input.questionPoints);
  return { ...result, criteria, totalScore };
}

function mockGrade(input: GradeInput): GradingResult {
  const max = input.questionPoints;
  return {
    criteria: input.rubric.criteria.map((c) => ({
      key: c.key,
      score: 3,
      maxScore: 4,
      comment: `（mock）${c.name}表现良好。`,
      evidence: [input.asr.transcript.split(".")[0] ?? ""],
    })),
    totalScore: Math.round(max * 0.75),
    overallFeedback: "（mock 评分）整体表达清晰，内容切题，继续保持！",
    strengths: ["内容紧扣主题", "句子结构完整"],
    improvements: ["可以尝试使用更多连接词", "注意动词时态一致"],
    flags: { offTopic: false, tooShort: false, unintelligible: false },
    confidence: "high",
  };
}

export async function gradeTranscript(input: GradeInput): Promise<{
  result: GradingResult;
  raw: unknown;
  model: string;
  promptVersion: string;
}> {
  if (isMockAi()) {
    const result = mockGrade(input);
    return { result, raw: result, model: "mock", promptVersion: PROMPT_VERSION };
  }

  const response = await anthropic().messages.create({
    model: GRADING_MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: buildSystemPrompt(input),
    messages: [{ role: "user", content: buildUserPrompt(input) }],
    output_config: {
      format: { type: "json_schema", schema: gradingJsonSchema },
    },
  });

  const text = firstText(response);
  const parsed = gradingResultSchema.parse(JSON.parse(text));
  return {
    result: clampResult(parsed, input),
    raw: JSON.parse(text),
    model: GRADING_MODEL,
    promptVersion: PROMPT_VERSION,
  };
}
