"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireTeacher, requireOwnAssignment, requireOwnClass } from "@/server/authz";
import { generateAssignment, regenerateQuestion, type GenerateParams } from "@/lib/ai/generate-assignment";

const generateParamsSchema = z.object({
  topic: z.string().min(1, "请输入主题").max(200),
  language: z.string().min(2).max(20),
  feedbackLanguage: z.string().min(2).max(20),
  gradeLevel: z.string().min(1).max(50),
  difficulty: z.string().min(1).max(50),
  type: z.enum(["OPEN_RESPONSE", "READ_ALOUD"]),
  questionCount: z.coerce.number().int().min(1).max(10),
});

export async function generateAssignmentAction(
  _prev: { error?: string } | undefined,
  formData: FormData
) {
  const teacher = await requireTeacher();
  const parsed = generateParamsSchema.safeParse({
    topic: formData.get("topic"),
    language: formData.get("language"),
    feedbackLanguage: formData.get("feedbackLanguage"),
    gradeLevel: formData.get("gradeLevel"),
    difficulty: formData.get("difficulty"),
    type: formData.get("type"),
    questionCount: formData.get("questionCount"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "输入有误" };
  const params = parsed.data;

  let assignmentId: string;
  try {
    const generated = await generateAssignment(params as GenerateParams);
    const assignment = await db.assignment.create({
      data: {
        teacherId: teacher.id,
        title: generated.title,
        description: generated.description,
        type: params.type,
        language: params.language,
        feedbackLanguage: params.feedbackLanguage,
        gradeLevel: params.gradeLevel,
        difficulty: params.difficulty,
        rubric: generated.rubric as unknown as Prisma.InputJsonValue,
        aiGenerationMeta: { params } as unknown as Prisma.InputJsonValue,
        questions: {
          create: generated.questions.map((q, i) => {
            // Distribute totalPoints so per-question points sum exactly to it
            // (100/3 → 34+33+33, not 33×3=99)
            const n = generated.questions.length;
            const base = Math.floor(generated.rubric.totalPoints / n);
            const remainder = generated.rubric.totalPoints - base * n;
            return {
              order: i,
              prompt: q.prompt,
              instructions: q.instructions,
              referenceText: q.referenceText,
              points: base + (i < remainder ? 1 : 0),
            };
          }),
        },
      },
    });
    assignmentId = assignment.id;
  } catch (e) {
    console.error("AI generation failed", e);
    return { error: "AI 生成失败，请稍后重试" };
  }
  redirect(`/teacher/assignments/${assignmentId}`);
}

export async function regenerateQuestionAction(formData: FormData) {
  const teacher = await requireTeacher();
  const assignmentId = String(formData.get("assignmentId") ?? "");
  const questionId = String(formData.get("questionId") ?? "");
  const feedback = String(formData.get("feedback") ?? "").trim() || undefined;

  const assignment = await requireOwnAssignment(assignmentId, teacher.id);
  if (assignment.status !== "DRAFT") throw new Error("已发布的作业不能重新生成题目");

  const questions = await db.question.findMany({
    where: { assignmentId },
    orderBy: { order: "asc" },
  });
  const target = questions.find((q) => q.id === questionId);
  if (!target) throw new Error("题目不存在");

  const meta = (assignment.aiGenerationMeta ?? {}) as { params?: GenerateParams };
  const params: GenerateParams = meta.params ?? {
    topic: assignment.title,
    language: assignment.language,
    gradeLevel: assignment.gradeLevel ?? "middle school",
    difficulty: assignment.difficulty ?? "intermediate",
    type: assignment.type,
    questionCount: questions.length,
  };

  const newQ = await regenerateQuestion(
    params,
    questions.filter((q) => q.id !== questionId).map((q) => q.prompt),
    feedback
  );
  await db.question.update({
    where: { id: questionId },
    data: {
      prompt: newQ.prompt,
      instructions: newQ.instructions,
      referenceText: newQ.referenceText,
    },
  });
  revalidatePath(`/teacher/assignments/${assignmentId}`);
}

export async function updateQuestionAction(formData: FormData) {
  const teacher = await requireTeacher();
  const questionId = String(formData.get("questionId") ?? "");
  const question = await db.question.findUniqueOrThrow({ where: { id: questionId } });
  await requireOwnAssignment(question.assignmentId, teacher.id);

  await db.question.update({
    where: { id: questionId },
    data: {
      prompt: String(formData.get("prompt") ?? question.prompt),
      instructions: String(formData.get("instructions") ?? question.instructions),
      referenceText: String(formData.get("referenceText") ?? "").trim() || null,
      maxDurationSec: Math.min(
        Math.max(parseInt(String(formData.get("maxDurationSec") ?? "180"), 10) || 180, 15),
        600
      ),
      points: Math.min(
        Math.max(parseInt(String(formData.get("points") ?? "20"), 10) || 20, 1),
        100
      ),
    },
  });
  revalidatePath(`/teacher/assignments/${question.assignmentId}`);
}

export async function updateAssignmentMetaAction(formData: FormData) {
  const teacher = await requireTeacher();
  const assignmentId = String(formData.get("assignmentId") ?? "");
  await requireOwnAssignment(assignmentId, teacher.id);

  await db.assignment.update({
    where: { id: assignmentId },
    data: {
      title: String(formData.get("title") ?? "").trim() || "未命名作业",
      description: String(formData.get("description") ?? ""),
      feedbackLanguage: String(formData.get("feedbackLanguage") ?? "zh-CN"),
    },
  });
  revalidatePath(`/teacher/assignments/${assignmentId}`);
}

export async function publishAssignmentAction(
  _prev: { error?: string } | undefined,
  formData: FormData
) {
  const teacher = await requireTeacher();
  const assignmentId = String(formData.get("assignmentId") ?? "");
  const classId = String(formData.get("classId") ?? "");
  const dueAtRaw = String(formData.get("dueAt") ?? "");

  if (!classId) return { error: "请选择班级" };
  await requireOwnAssignment(assignmentId, teacher.id);
  await requireOwnClass(classId, teacher.id);

  await db.$transaction([
    db.assignmentPublication.upsert({
      where: { assignmentId_classId: { assignmentId, classId } },
      update: { dueAt: dueAtRaw ? new Date(dueAtRaw) : null },
      create: {
        assignmentId,
        classId,
        dueAt: dueAtRaw ? new Date(dueAtRaw) : null,
      },
    }),
    db.assignment.update({
      where: { id: assignmentId },
      data: { status: "PUBLISHED" },
    }),
  ]);
  revalidatePath(`/teacher/assignments/${assignmentId}`);
  return {};
}
