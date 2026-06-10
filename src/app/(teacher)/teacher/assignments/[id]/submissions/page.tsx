import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import { releaseAllForPublication } from "@/server/actions/reviews";
import { Button, Card, EmptyState, StatusBadge } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "提交列表" };

type SubmissionWithMeta = {
  id: string;
  status: string;
  submittedAt: Date | null;
  studentId: string;
  needsAttention: boolean;
  finalScore: number | null;
  aiTotal: number | null;
};

const STATUS_PRIORITY: Record<string, number> = {
  FAILED: 0,
  AI_GRADED: 1,
  PROCESSING: 2,
  SUBMITTED: 3,
  RELEASED: 4,
  DRAFT: 5,
};

export default async function SubmissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pub?: string }>;
}) {
  const teacher = await requireTeacher();
  const { id } = await params;
  const { pub } = await searchParams;

  const assignment = await db.assignment.findFirst({
    where: { id, teacherId: teacher.id },
    include: { publications: { include: { class: true } } },
  });
  if (!assignment) notFound();
  if (assignment.publications.length === 0) {
    return <EmptyState title="该作业还未发布到任何班级" />;
  }
  const publication =
    assignment.publications.find((p) => p.id === pub) ?? assignment.publications[0];

  const [submissions, enrollments] = await Promise.all([
    db.submission.findMany({
      where: { publicationId: publication.id },
      include: {
        student: true,
        review: true,
        answers: { include: { grading: true } },
      },
    }),
    db.enrollment.findMany({
      where: { classId: publication.classId },
      include: { student: true },
    }),
  ]);

  const nameOf = (studentId: string) => {
    const e = enrollments.find((x) => x.studentId === studentId);
    return e?.displayName ?? e?.student.name ?? "未知学生";
  };

  const rows: SubmissionWithMeta[] = submissions
    .filter((s) => s.status !== "DRAFT")
    .map((s) => {
      const flagged = s.answers.some((a) => {
        const flags = (a.grading?.flags ?? {}) as Record<string, unknown>;
        return (
          flags.offTopic === true ||
          flags.tooShort === true ||
          flags.unintelligible === true ||
          a.grading?.confidence === "low"
        );
      });
      const aiTotal = s.answers.every((a) => a.grading)
        ? s.answers.reduce((sum, a) => sum + (a.grading?.totalScore ?? 0), 0)
        : null;
      return {
        id: s.id,
        status: s.status,
        submittedAt: s.submittedAt,
        studentId: s.studentId,
        needsAttention: flagged,
        finalScore: s.review?.finalScore ?? null,
        aiTotal,
      };
    })
    .sort((a, b) => {
      // attention-needed first within AI_GRADED, then by status priority
      const pa = STATUS_PRIORITY[a.status] ?? 9;
      const pb = STATUS_PRIORITY[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      if (a.needsAttention !== b.needsAttention) return a.needsAttention ? -1 : 1;
      return 0;
    });

  const submittedIds = new Set(submissions.filter((s) => s.status !== "DRAFT").map((s) => s.studentId));
  const missing = enrollments.filter((e) => !submittedIds.has(e.studentId));
  const readyCount = rows.filter((r) => r.status === "AI_GRADED").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        <p className="text-sm text-stone-500">
          {publication.class.name} · 截止 {formatDate(publication.dueAt)}
        </p>
        {assignment.publications.length > 1 && (
          <div className="mt-2 flex gap-2">
            {assignment.publications.map((p) => (
              <Link
                key={p.id}
                href={`/teacher/assignments/${assignment.id}/submissions?pub=${p.id}`}
                className={`rounded-full px-3 py-1 text-sm ${
                  p.id === publication.id
                    ? "bg-teal-700 text-white"
                    : "bg-stone-100 text-stone-600"
                }`}
              >
                {p.class.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {readyCount > 0 && (
        <Card className="flex items-center justify-between border-violet-200 bg-violet-50">
          <p className="text-sm">
            {readyCount} 份已完成 AI 评阅。逐份复核，或直接信任 AI 分数批量发布。
          </p>
          <form action={releaseAllForPublication}>
            <input type="hidden" name="publicationId" value={publication.id} />
            <Button type="submit" size="sm">
              批量发布 AI 分
            </Button>
          </form>
        </Card>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">提交（{rows.length}）</h2>
        {rows.length === 0 ? (
          <EmptyState title="还没有提交" />
        ) : (
          rows.map((r) => (
            <Link key={r.id} href={`/teacher/submissions/${r.id}`} className="block">
              <Card className="flex items-center justify-between py-3 hover:border-teal-300">
                <div>
                  <p className="font-medium">
                    {nameOf(r.studentId)}
                    {r.needsAttention && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
                        ⚠ 建议优先复核
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-stone-400">提交于 {formatDate(r.submittedAt)}</p>
                </div>
                <div className="flex items-center gap-3">
                  {r.finalScore != null ? (
                    <span className="font-mono text-sm">{r.finalScore} 分</span>
                  ) : r.aiTotal != null ? (
                    <span className="font-mono text-sm text-stone-400">AI {Math.round(r.aiTotal)} 分</span>
                  ) : null}
                  <StatusBadge status={r.status} />
                </div>
              </Card>
            </Link>
          ))
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">未提交（{missing.length}）</h2>
        {missing.length === 0 ? (
          <p className="text-sm text-stone-400">全员已提交 🎉</p>
        ) : (
          <p className="text-sm text-stone-600">
            {missing.map((e) => e.displayName ?? e.student.name).join("、")}
          </p>
        )}
      </section>
    </div>
  );
}
