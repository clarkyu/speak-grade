import Link from "next/link";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import { Card, StatusBadge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "教师工作台" };

export default async function TeacherDashboard() {
  const teacher = await requireTeacher();
  const [classes, assignments, pendingCount] = await Promise.all([
    db.class.findMany({
      where: { teacherId: teacher.id, archivedAt: null },
      include: { _count: { select: { enrollments: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.assignment.findMany({
      where: { teacherId: teacher.id },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    db.submission.count({
      where: {
        status: "AI_GRADED",
        publication: { assignment: { teacherId: teacher.id } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">工作台</h1>
      {pendingCount > 0 && (
        <Card className="border-violet-200 bg-violet-50">
          <p className="text-sm">
            有 <strong>{pendingCount}</strong> 份提交已完成 AI 评阅，等待你复核发布。
          </p>
        </Card>
      )}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">我的班级</h2>
          <Link href="/teacher/classes" className="text-sm text-teal-700 underline">
            全部 →
          </Link>
        </div>
        {classes.length === 0 ? (
          <EmptyState title="还没有班级" hint="先创建班级，再把邀请码发给学生" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {classes.map((c) => (
              <Link key={c.id} href={`/teacher/classes/${c.id}`}>
                <Card className="hover:border-teal-300">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-stone-500">
                    {c._count.enrollments} 名学生 · 邀请码 {c.inviteCode}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">最近作业</h2>
          <Link href="/teacher/assignments" className="text-sm text-teal-700 underline">
            全部 →
          </Link>
        </div>
        {assignments.length === 0 ? (
          <EmptyState title="还没有作业" hint="用 AI 出题，几秒钟生成一份口语作业" />
        ) : (
          <div className="space-y-2">
            {assignments.map((a) => (
              <Link key={a.id} href={`/teacher/assignments/${a.id}`} className="block">
                <Card className="flex items-center justify-between hover:border-teal-300">
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-stone-400">更新于 {formatDate(a.updatedAt)}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
