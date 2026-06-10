"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTeacher, requireOwnSubmission } from "@/server/authz";
import { aiTotalOf } from "@/lib/grading";
import { inngest, SUBMISSION_SUBMITTED } from "@/inngest/client";

/** Save teacher adjustments. AI originals in AiGrading are never touched. */
export async function saveReview(formData: FormData) {
  const teacher = await requireTeacher();
  const submissionId = String(formData.get("submissionId") ?? "");
  const submission = await requireOwnSubmission(submissionId, teacher.id);
  // Reviews only make sense once AI grading is complete; RELEASED stays
  // editable so teachers can correct mistakes (original AI score is preserved).
  if (submission.status !== "AI_GRADED" && submission.status !== "RELEASED") {
    throw new Error("评阅完成后才能复核");
  }

  const aiTotal = aiTotalOf(submission.answers);
  const finalScoreRaw = String(formData.get("finalScore") ?? "");
  const finalScore = finalScoreRaw === "" ? aiTotal : Number(finalScoreRaw);
  if (!Number.isFinite(finalScore) || finalScore < 0) throw new Error("分数无效");

  await db.teacherReview.upsert({
    where: { submissionId },
    update: {
      finalScore,
      teacherComment: String(formData.get("teacherComment") ?? "").trim() || null,
      reviewerId: teacher.id,
    },
    create: {
      submissionId,
      reviewerId: teacher.id,
      finalScore,
      teacherComment: String(formData.get("teacherComment") ?? "").trim() || null,
    },
  });
  revalidatePath(`/teacher/submissions/${submissionId}`);
}

export async function releaseSubmission(formData: FormData) {
  const teacher = await requireTeacher();
  const submissionId = String(formData.get("submissionId") ?? "");
  const submission = await requireOwnSubmission(submissionId, teacher.id);
  if (submission.status !== "AI_GRADED") throw new Error("该提交还不能发布");

  // Default the final score to the AI total if the teacher didn't adjust
  await db.$transaction([
    db.teacherReview.upsert({
      where: { submissionId },
      update: {},
      create: {
        submissionId,
        reviewerId: teacher.id,
        finalScore: aiTotalOf(submission.answers),
      },
    }),
    db.submission.update({
      where: { id: submissionId },
      data: { status: "RELEASED", releasedAt: new Date() },
    }),
  ]);
  revalidatePath(`/teacher/submissions/${submissionId}`);
}

/** Bulk release: trust the AI score for every AI_GRADED submission of a publication. */
export async function releaseAllForPublication(formData: FormData) {
  const teacher = await requireTeacher();
  const publicationId = String(formData.get("publicationId") ?? "");
  const publication = await db.assignmentPublication.findUniqueOrThrow({
    where: { id: publicationId },
    include: { assignment: true },
  });
  if (publication.assignment.teacherId !== teacher.id) throw new Error("无权操作");

  const ready = await db.submission.findMany({
    where: { publicationId, status: "AI_GRADED" },
    include: { answers: { include: { grading: { select: { totalScore: true } } } } },
  });
  const now = new Date();
  await db.$transaction(
    ready.flatMap((sub) => [
      db.teacherReview.upsert({
        where: { submissionId: sub.id },
        update: {},
        create: {
          submissionId: sub.id,
          reviewerId: teacher.id,
          finalScore: aiTotalOf(sub.answers),
        },
      }),
      db.submission.update({
        where: { id: sub.id },
        data: { status: "RELEASED", releasedAt: now },
      }),
    ])
  );
  revalidatePath(`/teacher/assignments/${publication.assignmentId}/submissions`);
}

/** Reset a FAILED submission and re-kick the pipeline (atomic — safe under double-click). */
export async function retryGrading(formData: FormData) {
  const teacher = await requireTeacher();
  const submissionId = String(formData.get("submissionId") ?? "");
  await requireOwnSubmission(submissionId, teacher.id);

  // Atomic claim: concurrent retries (double-click, multiple tabs) — only one wins
  const reset = await db.submission.updateMany({
    where: { id: submissionId, status: "FAILED" },
    data: { status: "SUBMITTED" },
  });
  if (reset.count === 0) throw new Error("仅失败的提交可以重试");

  await db.gradingJob.create({ data: { submissionId, status: "QUEUED" } });
  // New idempotency key per retry attempt
  await inngest.send({
    name: SUBMISSION_SUBMITTED,
    data: { submissionId },
    id: `retry-${submissionId}-${Date.now()}`,
  });
  revalidatePath(`/teacher/submissions/${submissionId}`);
}
