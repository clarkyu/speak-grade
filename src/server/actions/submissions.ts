"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStudent } from "@/server/authz";
import { inngest, SUBMISSION_SUBMITTED } from "@/inngest/client";

/** MVP rule: one attempt per publication. Stated in the UI before recording. */
const MAX_ATTEMPTS = 1;

async function requireEnrolledPublication(publicationId: string, studentId: string) {
  const publication = await db.assignmentPublication.findUniqueOrThrow({
    where: { id: publicationId },
    include: { class: true, assignment: true },
  });
  const enrolled = await db.enrollment.findUnique({
    where: { classId_studentId: { classId: publication.classId, studentId } },
  });
  if (!enrolled) throw new Error("你不在该班级中");
  return publication;
}

export async function ensureDraftSubmission(publicationId: string) {
  const student = await requireStudent();
  const publication = await requireEnrolledPublication(publicationId, student.id);

  const existing = await db.submission.findFirst({
    where: { publicationId, studentId: student.id },
    orderBy: { attemptNo: "desc" },
  });
  if (existing) return existing.id;

  if (publication.dueAt && !publication.allowLate && publication.dueAt < new Date()) {
    throw new Error("作业已截止");
  }
  const created = await db.submission.create({
    data: { publicationId, studentId: student.id, attemptNo: 1 },
  });
  return created.id;
}

/** Bind an uploaded media asset to a question (upsert the Answer). */
export async function attachAnswer(formData: FormData) {
  const student = await requireStudent();
  const submissionId = String(formData.get("submissionId") ?? "");
  const questionId = String(formData.get("questionId") ?? "");
  const mediaAssetId = String(formData.get("mediaAssetId") ?? "");

  const submission = await db.submission.findUniqueOrThrow({
    where: { id: submissionId },
    include: { publication: true },
  });
  if (submission.studentId !== student.id) throw new Error("无权操作");
  if (submission.status !== "DRAFT") throw new Error("已提交的作业不能修改");

  const { publication } = submission;
  if (publication.dueAt && !publication.allowLate && publication.dueAt < new Date()) {
    throw new Error("作业已截止");
  }

  // The question must belong to this submission's assignment — otherwise a
  // crafted request could attach answers to foreign questions and satisfy
  // the "all questions answered" check with bogus rows.
  const question = await db.question.findUniqueOrThrow({ where: { id: questionId } });
  if (question.assignmentId !== publication.assignmentId) {
    throw new Error("题目不属于该作业");
  }

  const media = await db.mediaAsset.findUniqueOrThrow({ where: { id: mediaAssetId } });
  if (media.ownerId !== student.id || media.status !== "UPLOADED") {
    throw new Error("媒体文件无效");
  }

  await db.answer.upsert({
    where: { submissionId_questionId: { submissionId, questionId } },
    update: { mediaAssetId, transcript: null, transcriptMeta: undefined, asrProvider: null },
    create: { submissionId, questionId, mediaAssetId },
  });
  revalidatePath(`/student/assignments/${submission.publicationId}`);
}

export async function submitSubmission(
  _prev: { error?: string } | undefined,
  formData: FormData
) {
  const student = await requireStudent();
  const submissionId = String(formData.get("submissionId") ?? "");

  const submission = await db.submission.findUniqueOrThrow({
    where: { id: submissionId },
    include: {
      answers: true,
      publication: { include: { assignment: { include: { questions: true } } } },
    },
  });
  if (submission.studentId !== student.id) return { error: "无权操作" };
  if (submission.status !== "DRAFT") return { error: "该作业已提交" };
  if (submission.attemptNo > MAX_ATTEMPTS) return { error: "已达提交次数上限" };

  const { publication } = submission;
  if (publication.dueAt && !publication.allowLate && publication.dueAt < new Date()) {
    return { error: "作业已截止，无法提交" };
  }

  const questionIds = publication.assignment.questions.map((q) => q.id);
  const answered = new Set(submission.answers.filter((a) => a.mediaAssetId).map((a) => a.questionId));
  const missing = questionIds.filter((id) => !answered.has(id));
  if (missing.length > 0) {
    return { error: `还有 ${missing.length} 题未作答` };
  }

  await db.$transaction([
    db.submission.update({
      where: { id: submissionId },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    }),
    db.gradingJob.create({ data: { submissionId, status: "QUEUED" } }),
  ]);

  await inngest.send({ name: SUBMISSION_SUBMITTED, data: { submissionId } });

  revalidatePath(`/student/assignments/${submission.publicationId}`);
  return { submitted: true };
}
