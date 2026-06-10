"use server";

import { revalidatePath } from "next/cache";
import { customAlphabet } from "nanoid";
import { db } from "@/lib/db";
import { requireTeacher, requireStudent, requireOwnClass } from "@/server/authz";

// Unambiguous alphabet for invite codes read aloud in classrooms
const inviteCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8);

export async function createClass(_prev: { error?: string } | undefined, formData: FormData) {
  const teacher = await requireTeacher();
  const name = String(formData.get("name") ?? "").trim();
  const gradeLevel = String(formData.get("gradeLevel") ?? "").trim() || null;
  if (!name) return { error: "请输入班级名称" };

  await db.class.create({
    data: { name, gradeLevel, teacherId: teacher.id, inviteCode: inviteCode() },
  });
  revalidatePath("/teacher/classes");
  return {};
}

export async function joinClass(_prev: { error?: string } | undefined, formData: FormData) {
  const student = await requireStudent();
  const code = String(formData.get("inviteCode") ?? "").toUpperCase().trim();
  if (!code) return { error: "请输入邀请码" };

  const cls = await db.class.findUnique({ where: { inviteCode: code } });
  if (!cls || cls.archivedAt) return { error: "邀请码无效" };

  await db.enrollment.upsert({
    where: { classId_studentId: { classId: cls.id, studentId: student.id } },
    update: {},
    create: { classId: cls.id, studentId: student.id },
  });
  revalidatePath("/student");
  return { joined: cls.name };
}

export async function updateEnrollment(formData: FormData) {
  const teacher = await requireTeacher();
  const enrollmentId = String(formData.get("enrollmentId") ?? "");
  const enrollment = await db.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
  });
  await requireOwnClass(enrollment.classId, teacher.id);

  await db.enrollment.update({
    where: { id: enrollmentId },
    data: {
      displayName: String(formData.get("displayName") ?? "").trim() || null,
      studentNumber: String(formData.get("studentNumber") ?? "").trim() || null,
    },
  });
  revalidatePath(`/teacher/classes/${enrollment.classId}`);
}

export async function removeEnrollment(formData: FormData) {
  const teacher = await requireTeacher();
  const enrollmentId = String(formData.get("enrollmentId") ?? "");
  const enrollment = await db.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
  });
  await requireOwnClass(enrollment.classId, teacher.id);
  await db.enrollment.delete({ where: { id: enrollmentId } });
  revalidatePath(`/teacher/classes/${enrollment.classId}`);
}
