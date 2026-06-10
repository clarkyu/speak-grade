import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStudent } from "@/server/authz";
import { Card } from "@/components/ui";
import { CRITERION_LABELS, type CriterionKey } from "@/lib/schemas/rubric";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "成绩与评语" };

interface CriterionScore {
  key: CriterionKey;
  score: number;
  maxScore: number;
  comment: string;
  evidence: string[];
}

export default async function ResultPage({
  params,
}: {
  params: Promise<{ pubId: string }>;
}) {
  const student = await requireStudent();
  const { pubId } = await params;

  const submission = await db.submission.findFirst({
    where: { publicationId: pubId, studentId: student.id, status: "RELEASED" },
    include: {
      review: true,
      publication: { include: { assignment: { include: { questions: { orderBy: { order: "asc" } } } } } },
      answers: { include: { grading: true, question: true } },
    },
  });
  if (!submission || !submission.review) notFound();

  const { assignment } = submission.publication;
  const totalPossible = assignment.questions.reduce((s, q) => s + q.points, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        <p className="text-sm text-stone-500">成绩发布于 {formatDate(submission.releasedAt)}</p>
      </div>

      <Card className="bg-teal-700 text-white">
        <p className="text-sm opacity-80">最终得分</p>
        <p className="text-4xl font-bold">
          {submission.review.finalScore}
          <span className="text-lg font-normal opacity-70"> / {totalPossible}</span>
        </p>
        {submission.review.teacherComment && (
          <p className="mt-2 border-t border-white/20 pt-2 text-sm">
            <strong>老师的话：</strong>
            {submission.review.teacherComment}
          </p>
        )}
      </Card>

      {submission.answers.map((answer, i) => {
        const grading = answer.grading;
        if (!grading) return null;
        const scores = (grading.scores ?? []) as unknown as CriterionScore[];
        const flags = (grading.flags ?? {}) as { strengths?: string[]; improvements?: string[] };
        return (
          <Card key={answer.id} className="space-y-3">
            <p className="text-sm font-semibold text-stone-500">
              第 {i + 1} 题 · 得分 {Math.round(grading.totalScore)} / {answer.question.points}
            </p>
            <p>{answer.question.prompt}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {scores.map((s) => (
                <div key={s.key} className="rounded-lg bg-stone-50 p-2 text-sm">
                  <p className="font-medium">
                    {CRITERION_LABELS[s.key] ?? s.key}{" "}
                    <span className="font-mono text-stone-400">
                      {s.score}/{s.maxScore}
                    </span>
                  </p>
                  <p className="mt-0.5 text-stone-600">{s.comment}</p>
                </div>
              ))}
            </div>
            <p className="rounded-lg bg-teal-50 p-3 text-sm">{grading.overallFeedback}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {flags.strengths && flags.strengths.length > 0 && (
                <div className="rounded-lg bg-emerald-50 p-3 text-sm">
                  <p className="font-medium text-emerald-800">👍 做得好</p>
                  <ul className="mt-1 list-inside list-disc text-emerald-700">
                    {flags.strengths.map((s, j) => (
                      <li key={j}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {flags.improvements && flags.improvements.length > 0 && (
                <div className="rounded-lg bg-amber-50 p-3 text-sm">
                  <p className="font-medium text-amber-800">💪 可以更好</p>
                  <ul className="mt-1 list-inside list-disc text-amber-700">
                    {flags.improvements.map((s, j) => (
                      <li key={j}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
