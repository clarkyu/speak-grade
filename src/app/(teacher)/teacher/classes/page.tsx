import Link from "next/link";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import { Card, EmptyState } from "@/components/ui";
import { CreateClassForm } from "./create-class-form";

export const metadata = { title: "班级管理" };

export default async function ClassesPage() {
  const teacher = await requireTeacher();
  const classes = await db.class.findMany({
    where: { teacherId: teacher.id, archivedAt: null },
    include: { _count: { select: { enrollments: true, publications: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">班级管理</h1>
      <CreateClassForm />
      {classes.length === 0 ? (
        <EmptyState title="还没有班级" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {classes.map((c) => (
            <Link key={c.id} href={`/teacher/classes/${c.id}`}>
              <Card className="hover:border-teal-300">
                <p className="font-medium">{c.name}</p>
                {c.gradeLevel && <p className="text-sm text-stone-500">{c.gradeLevel}</p>}
                <p className="mt-1 text-sm text-stone-500">
                  {c._count.enrollments} 名学生 · {c._count.publications} 次作业发布
                </p>
                <p className="mt-2 inline-block rounded bg-teal-50 px-2 py-0.5 font-mono text-sm text-teal-800">
                  邀请码 {c.inviteCode}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
