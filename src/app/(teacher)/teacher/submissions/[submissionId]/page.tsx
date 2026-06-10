import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireTeacher, ownsSubmission } from "@/server/authz";
import { presignDownload } from "@/lib/r2";
import { saveReview, releaseSubmission, retryGrading } from "@/server/actions/reviews";
import { Button, Card, Input, Label, StatusBadge, Textarea } from "@/components/ui";
import { CRITERION_LABELS } from "@/lib/schemas/rubric";
import {
  aiTotalOf,
  parseFlags,
  parseStringList,
  parseCriterionScores,
} from "@/lib/grading";
import { formatDate, formatDuration } from "@/lib/utils";
import { AudioTranscript } from "@/components/grading/audio-transcript";

export const metadata = { title: "复核提交" };

export default async function ReviewSubmissionPage({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const teacher = await requireTeacher();
  const { submissionId } = await params;

  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    include: {
      student: true,
      review: true,
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
      publication: {
        include: { class: true, assignment: { include: { questions: { orderBy: { order: "asc" } } } } },
      },
      answers: { include: { grading: true, mediaAsset: true, question: true } },
    },
  });
  if (!submission || !ownsSubmission(submission, teacher.id)) notFound();

  const enrollment = await db.enrollment.findUnique({
    where: {
      classId_studentId: {
        classId: submission.publication.classId,
        studentId: submission.studentId,
      },
    },
  });
  const studentName = enrollment?.displayName ?? submission.student.name;
  const aiTotal = aiTotalOf(submission.answers);

  // Presign playback URLs server-side (parallel — independent calls)
  const withMedia = submission.answers.filter((a) => a.mediaAsset);
  const urls = await Promise.all(
    withMedia.map((a) => presignDownload(a.mediaAsset!.r2Key, 3600))
  );
  const mediaUrls = new Map(withMedia.map((a, i) => [a.id, urls[i]]));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{studentName} 的提交</h1>
          <p className="text-sm text-stone-500">
            {submission.publication.assignment.title} · {submission.publication.class.name} · 提交于{" "}
            {formatDate(submission.submittedAt)}
          </p>
        </div>
        <StatusBadge status={submission.status} />
      </div>

      {submission.status === "FAILED" && (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm text-red-700">
            AI 评阅失败：{submission.jobs[0]?.lastError ?? "未知错误"}
          </p>
          <form action={retryGrading} className="mt-2">
            <input type="hidden" name="submissionId" value={submission.id} />
            <Button type="submit" size="sm" variant="danger">
              重试评阅
            </Button>
          </form>
        </Card>
      )}

      {(submission.status === "SUBMITTED" || submission.status === "PROCESSING") && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-700">AI 正在评阅中，请稍后刷新页面。</p>
        </Card>
      )}

      {submission.answers.map((answer, i) => {
        const grading = answer.grading;
        const scores = parseCriterionScores(grading?.scores);
        const flags = parseFlags(grading?.flags);
        const strengths = parseStringList(grading?.strengths);
        const improvements = parseStringList(grading?.improvements);
        const meta = (answer.transcriptMeta ?? {}) as {
          words?: { word: string; start: number; end: number; confidence: number }[];
        };
        const flagLabels = [
          flags.offTopic && "疑似跑题",
          flags.tooShort && "回答过短",
          flags.unintelligible && "难以辨识",
          grading?.confidence === "low" && "AI 置信度低",
        ].filter(Boolean) as string[];

        return (
          <Card key={answer.id} className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-stone-500">
                第 {i + 1} 题 · {answer.question.points} 分 · 时长{" "}
                {formatDuration(answer.durationSec)}
              </p>
              <p className="mt-1">{answer.question.prompt}</p>
            </div>

            {answer.mediaAsset && mediaUrls.has(answer.id) && (
              <AudioTranscript
                src={mediaUrls.get(answer.id)!}
                transcript={answer.transcript ?? ""}
                words={meta.words ?? []}
                isVideo={answer.mediaAsset.kind === "VIDEO"}
              />
            )}

            {grading && (
              <div className="space-y-3">
                {flagLabels.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {flagLabels.map((f) => (
                      <span
                        key={f}
                        className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700"
                      >
                        ⚠ {f}
                      </span>
                    ))}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-left text-xs text-stone-400">
                        <th className="py-1 pr-2">维度</th>
                        <th className="py-1 pr-2">得分</th>
                        <th className="py-1">点评</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scores.map((s) => (
                        <tr key={s.key} className="border-b border-stone-100 align-top">
                          <td className="py-1.5 pr-2 whitespace-nowrap">
                            {CRITERION_LABELS[s.key] ?? s.key}
                          </td>
                          <td className="py-1.5 pr-2 font-mono whitespace-nowrap">
                            {s.score}/{s.maxScore}
                          </td>
                          <td className="py-1.5 text-stone-600">{s.comment}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="rounded-lg bg-teal-50 p-3 text-sm text-stone-700">
                  <strong>本题 AI 得分 {Math.round(grading.totalScore)} 分</strong> ·{" "}
                  {grading.overallFeedback}
                </p>
                {(strengths.length > 0 || improvements.length > 0) && (
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    {strengths.length > 0 && (
                      <div className="rounded-lg bg-emerald-50 p-2">
                        <p className="font-medium text-emerald-800">优点</p>
                        <ul className="list-inside list-disc text-emerald-700">
                          {strengths.map((s, j) => (
                            <li key={j}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {improvements.length > 0 && (
                      <div className="rounded-lg bg-amber-50 p-2">
                        <p className="font-medium text-amber-800">改进建议</p>
                        <ul className="list-inside list-disc text-amber-700">
                          {improvements.map((s, j) => (
                            <li key={j}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}

      {(submission.status === "AI_GRADED" || submission.status === "RELEASED") && (
        <Card>
          <h2 className="mb-3 font-semibold">
            复核与发布
            <span className="ml-2 text-sm font-normal text-stone-400">
              AI 总分 {Math.round(aiTotal)} 分
            </span>
          </h2>
          <form action={saveReview} className="space-y-3">
            <input type="hidden" name="submissionId" value={submission.id} />
            <div className="flex items-end gap-3">
              <div>
                <Label htmlFor="finalScore">最终得分</Label>
                <Input
                  id="finalScore"
                  name="finalScore"
                  type="number"
                  step="0.5"
                  min={0}
                  defaultValue={submission.review?.finalScore ?? Math.round(aiTotal)}
                  className="w-28"
                />
              </div>
              <Button type="submit" variant="outline">
                保存调整
              </Button>
            </div>
            <div>
              <Label htmlFor="teacherComment">教师评语（可选，学生可见）</Label>
              <Textarea
                id="teacherComment"
                name="teacherComment"
                rows={2}
                defaultValue={submission.review?.teacherComment ?? ""}
              />
            </div>
          </form>
          {submission.status === "AI_GRADED" && (
            <form action={releaseSubmission} className="mt-3 border-t border-stone-100 pt-3">
              <input type="hidden" name="submissionId" value={submission.id} />
              <Button type="submit">发布成绩给学生</Button>
            </form>
          )}
          {submission.status === "RELEASED" && (
            <p className="mt-3 text-sm text-emerald-700">
              已于 {formatDate(submission.releasedAt)} 发布给学生。
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
