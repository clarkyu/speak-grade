import Link from "next/link";
import { db } from "@/lib/db";
import { requireStudent } from "@/server/authz";
import { Card, EmptyState, StatusBadge } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "我的作业" };

export default async function StudentHome() {
  const student = await requireStudent();
  const enrollments = await db.enrollment.findMany({
    where: { studentId: student.id },
    select: { classId: true },
  });
  const classIds = enrollments.map((e) => e.classId);

  const publications = await db.assignmentPublication.findMany({
    where: { classId: { in: classIds } },
    include: {
      assignment: true,
      class: true,
      submissions: { where: { studentId: student.id } },
    },
    orderBy: [{ dueAt: "asc" }, { publishedAt: "desc" }],
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">我的作业</h1>
      {classIds.length === 0 ? (
        <EmptyState title="还没有加入班级" hint="向老师索要邀请码，在「加入班级」中输入" />
      ) : publications.length === 0 ? (
        <EmptyState title="暂时没有作业 🎉" />
      ) : (
        <div className="space-y-2">
          {publications.map((p) => {
            const sub = p.submissions[0];
            const overdue = p.dueAt && p.dueAt < new Date() && (!sub || sub.status === "DRAFT");
            const href =
              sub?.status === "RELEASED"
                ? `/student/assignments/${p.id}/result`
                : `/student/assignments/${p.id}`;
            return (
              <Link key={p.id} href={href} className="block">
                <Card className="flex items-center justify-between hover:border-teal-300">
                  <div>
                    <p className="font-medium">{p.assignment.title}</p>
                    <p className="text-xs text-stone-400">
                      {p.class.name} · 截止 {formatDate(p.dueAt)}
                      {overdue && <span className="ml-1 text-red-500">已截止</span>}
                    </p>
                  </div>
                  {sub ? (
                    <StatusBadge
                      status={
                        sub.status === "AI_GRADED" || sub.status === "PROCESSING" || sub.status === "FAILED"
                          ? "SUBMITTED"
                          : sub.status
                      }
                    />
                  ) : (
                    <span className="text-sm text-teal-700">去完成 →</span>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
