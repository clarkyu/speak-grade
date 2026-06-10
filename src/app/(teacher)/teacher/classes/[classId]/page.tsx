import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import { updateEnrollment, removeEnrollment } from "@/server/actions/classes";
import { Button, Card, EmptyState, Input } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "班级详情" };

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const teacher = await requireTeacher();
  const { classId } = await params;
  const cls = await db.class.findFirst({
    where: { id: classId, teacherId: teacher.id },
    include: {
      enrollments: { include: { student: true }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!cls) notFound();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{cls.name}</h1>
        <p className="mt-1 text-stone-500">
          邀请码：
          <span className="rounded bg-teal-50 px-2 py-0.5 font-mono font-bold text-teal-800">
            {cls.inviteCode}
          </span>
          <span className="ml-2 text-sm">（发给学生，学生在「加入班级」中输入）</span>
        </p>
      </div>

      <section>
        <h2 className="mb-2 font-semibold">学生名册（{cls.enrollments.length}）</h2>
        {cls.enrollments.length === 0 ? (
          <EmptyState title="还没有学生加入" hint="把上面的邀请码发给学生" />
        ) : (
          <div className="space-y-2">
            {cls.enrollments.map((e) => (
              <Card key={e.id} className="py-3">
                <form
                  action={updateEnrollment}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <input type="hidden" name="enrollmentId" value={e.id} />
                  <div className="flex-1">
                    <p className="text-sm font-medium">
                      {e.displayName ?? e.student.name}
                      <span className="ml-2 text-xs text-stone-400">
                        注册名 {e.student.name} · 加入于 {formatDate(e.joinedAt)}
                      </span>
                    </p>
                  </div>
                  <Input
                    name="displayName"
                    defaultValue={e.displayName ?? ""}
                    placeholder="显示姓名"
                    className="h-8 sm:w-32"
                  />
                  <Input
                    name="studentNumber"
                    defaultValue={e.studentNumber ?? ""}
                    placeholder="学号"
                    className="h-8 sm:w-28"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    保存
                  </Button>
                </form>
                <form action={removeEnrollment} className="mt-1 text-right">
                  <input type="hidden" name="enrollmentId" value={e.id} />
                  <button className="text-xs text-red-500 underline-offset-2 hover:underline">
                    移出班级
                  </button>
                </form>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
