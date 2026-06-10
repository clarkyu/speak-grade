import { inngest, SUBMISSION_SUBMITTED } from "../client";
import { db } from "@/lib/db";
import { presignDownload } from "@/lib/r2";
import { getAsrProvider } from "@/lib/ai/asr/provider";
import { gradeTranscript } from "@/lib/ai/grade-transcript";
import { rubricSchema } from "@/lib/schemas/rubric";
import type { Prisma } from "@prisma/client";

/**
 * Async grading pipeline: claim → ASR per answer → Claude per answer → finalize.
 * Each answer's ASR and grading run as separate steps so they retry independently.
 * Idempotency key = submissionId; the atomic claim prevents double-processing.
 */
export const gradeSubmission = inngest.createFunction(
  {
    id: "grade-submission",
    // Dedupe relies on the atomic SUBMITTED→PROCESSING claim below, not on
    // Inngest idempotency keys — teacher retries must be re-processable.
    retries: 3,
    concurrency: { limit: 5 },
    triggers: [{ event: SUBMISSION_SUBMITTED }],
    onFailure: async ({ event }) => {
      const submissionId = event.data.event.data.submissionId as string;
      await db.submission.updateMany({
        where: { id: submissionId, status: "PROCESSING" },
        data: { status: "FAILED" },
      });
      await db.gradingJob.updateMany({
        where: { submissionId, status: { in: ["QUEUED", "RUNNING"] } },
        data: {
          status: "FAILED",
          lastError: String(event.data.error?.message ?? "unknown error").slice(0, 2000),
          finishedAt: new Date(),
        },
      });
    },
  },
  async ({ event, step }) => {
    const { submissionId } = event.data as { submissionId: string };

    // Step 1 — atomic claim: SUBMITTED → PROCESSING
    const claimed = await step.run("claim", async () => {
      const res = await db.submission.updateMany({
        where: { id: submissionId, status: "SUBMITTED" },
        data: { status: "PROCESSING" },
      });
      if (res.count === 1) {
        await db.gradingJob.updateMany({
          where: { submissionId, status: "QUEUED" },
          data: { status: "RUNNING", attempts: { increment: 1 } },
        });
      }
      return res.count === 1;
    });
    if (!claimed) return { skipped: true, reason: "not in SUBMITTED state" };

    // Keep this step's payload slim — its JSON result is replayed into every
    // subsequent step invocation by Inngest.
    const submission = await step.run("load", async () => {
      return db.submission.findUniqueOrThrow({
        where: { id: submissionId },
        select: {
          id: true,
          answers: {
            select: {
              id: true,
              transcript: true,
              mediaAsset: { select: { r2Key: true, mimeType: true } },
            },
          },
          publication: {
            select: {
              assignment: {
                select: {
                  language: true,
                  feedbackLanguage: true,
                  gradeLevel: true,
                  rubric: true,
                },
              },
            },
          },
        },
      });
    });

    const assignment = submission.publication.assignment;
    const rubric = rubricSchema.parse(assignment.rubric);

    // Step 2 — ASR per answer (independent retries)
    for (const answer of submission.answers) {
      if (!answer.mediaAsset || answer.transcript) continue;
      const media = answer.mediaAsset;
      await step.run(`asr-${answer.id}`, async () => {
        const url = await presignDownload(media.r2Key, 1800);
        const asr = await getAsrProvider();
        const result = await asr.transcribeUrl(url, {
          language: assignment.language,
          mimeType: media.mimeType,
        });
        await db.answer.update({
          where: { id: answer.id },
          data: {
            transcript: result.transcript,
            transcriptMeta: {
              words: result.words,
              avgConfidence: result.avgConfidence,
            } as unknown as Prisma.InputJsonValue,
            asrProvider: result.provider,
            durationSec: result.durationSec,
          },
        });
        return { chars: result.transcript.length };
      });
    }

    // Step 3 — Claude grading per answer (independent retries)
    for (const answer of submission.answers) {
      await step.run(`grade-${answer.id}`, async () => {
        const fresh = await db.answer.findUniqueOrThrow({
          where: { id: answer.id },
          include: { grading: true, question: true },
        });
        if (fresh.grading) return { skipped: true };

        const meta = (fresh.transcriptMeta ?? {}) as {
          words?: { word: string; start: number; end: number; confidence: number }[];
          avgConfidence?: number | null;
        };

        const { result, raw, model, promptVersion } = await gradeTranscript({
          language: assignment.language,
          feedbackLanguage: assignment.feedbackLanguage,
          gradeLevel: assignment.gradeLevel,
          rubric,
          questionPrompt: fresh.question.prompt,
          questionInstructions: fresh.question.instructions,
          referenceText: fresh.question.referenceText,
          questionPoints: fresh.question.points,
          asr: {
            transcript: fresh.transcript ?? "",
            words: meta.words ?? [],
            durationSec: fresh.durationSec,
            avgConfidence: meta.avgConfidence ?? null,
            provider: fresh.asrProvider ?? "unknown",
          },
        });

        await db.aiGrading.create({
          data: {
            answerId: fresh.id,
            model,
            promptVersion,
            scores: result.criteria as unknown as Prisma.InputJsonValue,
            overallFeedback: result.overallFeedback,
            totalScore: result.totalScore,
            confidence: result.confidence,
            flags: result.flags as unknown as Prisma.InputJsonValue,
            strengths: result.strengths as unknown as Prisma.InputJsonValue,
            improvements: result.improvements as unknown as Prisma.InputJsonValue,
            rawResponse: raw as Prisma.InputJsonValue,
          },
        });
        return { totalScore: result.totalScore };
      });
    }

    // Step 4 — finalize
    await step.run("finalize", async () => {
      await db.submission.update({
        where: { id: submissionId },
        data: { status: "AI_GRADED", gradedAt: new Date() },
      });
      await db.gradingJob.updateMany({
        where: { submissionId, status: "RUNNING" },
        data: { status: "SUCCEEDED", finishedAt: new Date() },
      });
    });

    return { graded: submission.answers.length };
  }
);
