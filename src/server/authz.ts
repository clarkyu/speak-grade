import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function requireUser() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return session.user;
}

export async function requireTeacher() {
  const user = await requireUser();
  if (user.role !== "TEACHER") redirect("/student");
  return user;
}

export async function requireStudent() {
  const user = await requireUser();
  if (user.role !== "STUDENT") redirect("/teacher");
  return user;
}

/** Throws unless the class belongs to the teacher. */
export async function requireOwnClass(classId: string, teacherId: string) {
  const cls = await db.class.findFirst({ where: { id: classId, teacherId } });
  if (!cls) throw new Error("无权访问该班级");
  return cls;
}

/** Throws unless the assignment belongs to the teacher. */
export async function requireOwnAssignment(assignmentId: string, teacherId: string) {
  const assignment = await db.assignment.findFirst({
    where: { id: assignmentId, teacherId },
  });
  if (!assignment) throw new Error("无权访问该作业");
  return assignment;
}

/** Single definition of submission ownership — used by actions and pages alike. */
export function ownsSubmission(
  submission: { publication: { assignment: { teacherId: string } } },
  teacherId: string
): boolean {
  return submission.publication.assignment.teacherId === teacherId;
}

/** Throws unless the submission's assignment belongs to the teacher. */
export async function requireOwnSubmission(submissionId: string, teacherId: string) {
  const submission = await db.submission.findUniqueOrThrow({
    where: { id: submissionId },
    include: {
      publication: { include: { assignment: true } },
      answers: { include: { grading: { select: { totalScore: true } } } },
    },
  });
  if (!ownsSubmission(submission, teacherId)) throw new Error("无权访问该提交");
  return submission;
}
