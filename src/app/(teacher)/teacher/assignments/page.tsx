import Link from "next/link";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import { Card, EmptyState, StatusBadge, Button } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "作业列表" };

export default async function AssignmentsPage() {
  const teacher = await requireTeacher();
  const assignments = await db.assignment.findMany({
    where: { teacherId: teacher.id },
    include: {
      _count: { select: { questions: true, publications: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">作业</h1>
        <Link href="/teacher/assignments/new">
          <Button>+ AI 出题</Button>
        </Link>
      </div>
      {assignments.length === 0 ? (
        <EmptyState title="还没有作业" hint="点击右上角用 AI 生成第一份口语作业" />
      ) : (
        <div className="space-y-2">
          {assignments.map((a) => (
            <Link key={a.id} href={`/teacher/assignments/${a.id}`} className="block">
              <Card className="flex items-center justify-between hover:border-teal-300">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-stone-400">
                    {a._count.questions} 题 · 发布到 {a._count.publications} 个班级 · 更新于{" "}
                    {formatDate(a.updatedAt)}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
