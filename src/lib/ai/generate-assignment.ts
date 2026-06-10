import { anthropic, GRADING_MODEL, firstText, isMockAi } from "./anthropic";
import {
  generatedAssignmentSchema,
  generatedAssignmentJsonSchema,
  generatedQuestionSchema,
  generatedQuestionJsonSchema,
  type GeneratedAssignment,
  type GeneratedQuestion,
} from "@/lib/schemas/assignment";

export interface GenerateParams {
  topic: string;
  language: string;
  gradeLevel: string;
  difficulty: string;
  type: "OPEN_RESPONSE" | "READ_ALOUD";
  questionCount: number;
}

function generationSystemPrompt(params: GenerateParams): string {
  return [
    `You are an expert ${params.language} oral language teacher designing a speaking assignment.`,
    `Audience: ${params.gradeLevel} students, difficulty: ${params.difficulty}.`,
    params.type === "READ_ALOUD"
      ? `Assignment type: read-aloud. Every question MUST include a "referenceText" passage appropriate for the level (40-120 words).`
      : `Assignment type: open spoken response. Set "referenceText" to null. Questions should elicit 1-3 minutes of free speech.`,
    ``,
    `Rubric requirements: exactly these five criteria keys — content_relevance, grammar, vocabulary, fluency, coherence.`,
    `Each criterion: a localized "name", a weight (all weights sum to 1.0), and 4 levels (score 1-4) with concrete, observable descriptors.`,
    `totalPoints: 100. Write prompts/instructions in ${params.language}; rubric names and descriptors should be bilingual-friendly and concrete.`,
  ].join("\n");
}

function mockAssignment(params: GenerateParams): GeneratedAssignment {
  const weights = [0.25, 0.2, 0.2, 0.2, 0.15];
  const keys = ["content_relevance", "grammar", "vocabulary", "fluency", "coherence"] as const;
  const names = ["内容相关性", "语法", "词汇", "流利度", "连贯性"];
  return {
    title: `（mock）${params.topic} 口语练习`,
    description: `围绕「${params.topic}」的口语作业（${params.difficulty}）。`,
    questions: Array.from({ length: params.questionCount }, (_, i) => ({
      prompt: `Question ${i + 1}: Talk about ${params.topic}. What do you like about it and why?`,
      instructions: "Speak for 1-2 minutes. Use complete sentences.",
      referenceText:
        params.type === "READ_ALOUD"
          ? "The quick brown fox jumps over the lazy dog. Reading aloud helps you practice pronunciation and rhythm."
          : null,
    })),
    rubric: {
      criteria: keys.map((key, i) => ({
        key,
        name: names[i],
        weight: weights[i],
        levels: [1, 2, 3, 4].map((score) => ({
          score,
          descriptor: `${names[i]} 等级 ${score} 的具体描述。`,
        })),
      })),
      totalPoints: 100,
    },
  };
}

export async function generateAssignment(params: GenerateParams): Promise<GeneratedAssignment> {
  if (isMockAi()) return mockAssignment(params);

  const response = await anthropic().messages.create({
    model: GRADING_MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    system: generationSystemPrompt(params),
    messages: [
      {
        role: "user",
        content: `Create the assignment now. Topic: ${params.topic}. Number of questions: ${params.questionCount}.`,
      },
    ],
    output_config: {
      format: { type: "json_schema", schema: generatedAssignmentJsonSchema },
    },
  });

  return generatedAssignmentSchema.parse(JSON.parse(firstText(response)));
}

/**
 * Regenerate a single question. Existing questions are passed as context so
 * the replacement doesn't duplicate them — teachers shouldn't have to redo
 * the whole set because one question missed.
 */
export async function regenerateQuestion(
  params: GenerateParams,
  existingPrompts: string[],
  feedback?: string
): Promise<GeneratedQuestion> {
  if (isMockAi()) {
    return {
      prompt: `（mock 重新生成）Describe a memorable experience related to ${params.topic}.`,
      instructions: "Speak for 1-2 minutes.",
      referenceText: params.type === "READ_ALOUD" ? "A new reference passage for reading aloud." : null,
    };
  }

  const response = await anthropic().messages.create({
    model: GRADING_MODEL,
    max_tokens: 4000,
    thinking: { type: "adaptive" },
    system: generationSystemPrompt(params),
    messages: [
      {
        role: "user",
        content: [
          `Generate ONE new question for this assignment. It must NOT duplicate any of the existing questions:`,
          ...existingPrompts.map((p, i) => `${i + 1}. ${p}`),
          feedback ? `Teacher feedback on what to change: ${feedback}` : "",
        ].join("\n"),
      },
    ],
    output_config: {
      format: { type: "json_schema", schema: generatedQuestionJsonSchema },
    },
  });

  return generatedQuestionSchema.parse(JSON.parse(firstText(response)));
}
