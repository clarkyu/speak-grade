import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStudent } from "@/server/authz";
import { ensureDraftSubmission } from "@/server/actions/submissions";
import { Card, StatusBadge } from "@/components/ui";
import { formatDate, formatDuration } from "@/lib/utils";
import { AnswerRecorder } from "@/components/recorder/answer-recorder";
import { SubmitPanel } from "./submit-panel";

export const metadata = { title: "作答" };

export default async function AnswerPage({
  params,
}: {
  params: Promise<{ pubId: string }>;
}) {
  const student = await requireStudent();
  const { pubId } = await params;

  const publication = await db.assignmentPublication.findUnique({
    where: { id: pubId },
    include: {
      class: true,
      assignment: { include: { questions: { orderBy: { order: "asc" } } } },
    },
  });
  if (!publication) notFound();
  const enrolled = await db.enrollment.findUnique({
    where: { classId_studentId: { classId: publication.classId, studentId: student.id } },
  });
  if (!enrolled) notFound();

  const submissionId = await ensureDraftSubmission(pubId);
  const submission = await db.submission.findUniqueOrThrow({
    where: { id: submissionId },
    include: { answers: { include: { mediaAsset: true } } },
  });

  if (submission.status === "RELEASED") redirect(`/student/assignments/${pubId}/result`);

  const { assignment } = publication;
  const answeredMap = new Map(
    submission.answers.filter((a) => a.mediaAssetId).map((a) => [a.questionId, a])
  );
  const isDraft = submission.status === "DRAFT";
  const answeredCount = assignment.questions.filter((q) => answeredMap.has(q.id)).length;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-2xl font-bold">{assignment.title}</h1>
          <StatusBadge status={isDraft ? "DRAFT" : "SUBMITTED"} />
        </div>
        <p className="mt-1 text-sm text-stone-500">
          {publication.class.name} · 截止 {formatDate(publication.dueAt)}
        </p>
        {assignment.description && (
          <p className="mt-2 text-sm text-stone-600">{assignment.description}</p>
        )}
      </div>

      {!isDraft && (
        <Card className="border-blue-200 bg-blue-50">
          <p className="text-sm text-blue-700">
            已提交，等待老师批改后即可查看成绩与评语。
          </p>
        </Card>
      )}

      {assignment.questions.map((q, i) => (
        <Card key={q.id} className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-stone-500">
              第 {i + 1} 题 · {q.points} 分 · 限时 {formatDuration(q.maxDurationSec)}
            </p>
            {answeredMap.has(q.id) && <span className="text-sm text-emerald-600">✓ 已录</span>}
          </div>
          <p className="font-medium">{q.prompt}</p>
          {q.instructions && <p className="text-sm text-stone-500">{q.instructions}</p>}
          {q.referenceText && (
            <blockquote className="rounded-lg bg-stone-50 p-3 text-sm leading-6">
              {q.referenceText}
            </blockquote>
          )}
          {isDraft && (
            <AnswerRecorder
              submissionId={submission.id}
              questionId={q.id}
              maxDurationSec={q.maxDurationSec}
              answered={answeredMap.has(q.id)}
            />
          )}
        </Card>
      ))}

      {isDraft && (
        <SubmitPanel
          submissionId={submission.id}
          total={assignment.questions.length}
          answered={answeredCount}
        />
      )}

      <p className="text-center text-xs text-stone-400">
        你的录音仅本班老师可以听到。提交后不可修改，每次作业只能提交一次。
      </p>
    </div>
  );
}
