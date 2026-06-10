import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireTeacher } from "@/server/authz";
import {
  updateAssignmentMetaAction,
  updateQuestionAction,
  regenerateQuestionAction,
} from "@/server/actions/assignments";
import { rubricSchema } from "@/lib/schemas/rubric";
import { Button, Card, Input, Label, Select, StatusBadge, Textarea } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { PublishForm } from "./publish-form";

export const metadata = { title: "作业详情" };

export default async function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teacher = await requireTeacher();
  const { id } = await params;
  const assignment = await db.assignment.findFirst({
    where: { id, teacherId: teacher.id },
    include: {
      questions: { orderBy: { order: "asc" } },
      publications: { include: { class: true, _count: { select: { submissions: true } } } },
    },
  });
  if (!assignment) notFound();

  const classes = await db.class.findMany({
    where: { teacherId: teacher.id, archivedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const rubric = rubricSchema.safeParse(assignment.rubric);
  const isDraft = assignment.status === "DRAFT";

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        <StatusBadge status={assignment.status} />
      </div>

      {/* Meta */}
      <Card>
        <h2 className="mb-3 font-semibold">基本信息</h2>
        <form action={updateAssignmentMetaAction} className="space-y-3">
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <div>
            <Label htmlFor="title">标题</Label>
            <Input id="title" name="title" defaultValue={assignment.title} />
          </div>
          <div>
            <Label htmlFor="description">说明</Label>
            <Textarea
              id="description"
              name="description"
              rows={2}
              defaultValue={assignment.description}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="feedbackLanguage">评语语言</Label>
              <Select
                id="feedbackLanguage"
                name="feedbackLanguage"
                defaultValue={assignment.feedbackLanguage}
              >
                <option value="zh-CN">中文</option>
                <option value="en-US">英语</option>
              </Select>
            </div>
            <div className="self-end text-sm text-stone-500">
              目标语言 {assignment.language} · {assignment.gradeLevel ?? "未设年级"}
            </div>
          </div>
          <Button type="submit" size="sm" variant="outline">
            保存基本信息
          </Button>
        </form>
      </Card>

      {/* Questions */}
      <section className="space-y-3">
        <h2 className="font-semibold">题目（{assignment.questions.length}）</h2>
        {assignment.questions.map((q, i) => (
          <Card key={q.id}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-stone-500">第 {i + 1} 题 · {q.points} 分</p>
              {isDraft && (
                <form action={regenerateQuestionAction}>
                  <input type="hidden" name="assignmentId" value={assignment.id} />
                  <input type="hidden" name="questionId" value={q.id} />
                  <Button type="submit" size="sm" variant="ghost">
                    ↻ AI 重新生成此题
                  </Button>
                </form>
              )}
            </div>
            <form action={updateQuestionAction} className="space-y-3">
              <input type="hidden" name="questionId" value={q.id} />
              <div>
                <Label>题干</Label>
                <Textarea name="prompt" rows={2} defaultValue={q.prompt} />
              </div>
              <div>
                <Label>作答说明</Label>
                <Textarea name="instructions" rows={2} defaultValue={q.instructions} />
              </div>
              {assignment.type === "READ_ALOUD" && (
                <div>
                  <Label>朗读原文</Label>
                  <Textarea name="referenceText" rows={3} defaultValue={q.referenceText ?? ""} />
                </div>
              )}
              <div className="flex items-end gap-3">
                <div>
                  <Label>时长上限（秒）</Label>
                  <Input
                    name="maxDurationSec"
                    type="number"
                    min={15}
                    max={600}
                    defaultValue={q.maxDurationSec}
                    className="w-28"
                  />
                </div>
                <div>
                  <Label>分值</Label>
                  <Input
                    name="points"
                    type="number"
                    min={1}
                    max={100}
                    defaultValue={q.points}
                    className="w-24"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  保存此题
                </Button>
              </div>
            </form>
          </Card>
        ))}
      </section>

      {/* Rubric */}
      {rubric.success && (
        <Card>
          <h2 className="mb-3 font-semibold">评分量规（总分 {rubric.data.totalPoints}）</h2>
          <div className="space-y-3">
            {rubric.data.criteria.map((c) => (
              <div key={c.key}>
                <p className="text-sm font-medium">
                  {c.name}
                  <span className="ml-2 text-xs text-stone-400">
                    权重 {Math.round(c.weight * 100)}%
                  </span>
                </p>
                <ul className="mt-1 space-y-0.5 text-xs text-stone-500">
                  {c.levels
                    .slice()
                    .sort((a, b) => b.score - a.score)
                    .map((l) => (
                      <li key={l.score}>
                        <span className="font-mono">{l.score} 分</span> — {l.descriptor}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Publish */}
      <Card>
        <h2 className="mb-3 font-semibold">发布到班级</h2>
        {classes.length === 0 ? (
          <p className="text-sm text-stone-500">
            还没有班级，先去
            <Link href="/teacher/classes" className="text-teal-700 underline">
              创建班级
            </Link>
            。
          </p>
        ) : (
          <PublishForm
            assignmentId={assignment.id}
            classes={classes.map((c) => ({ id: c.id, name: c.name }))}
          />
        )}
        {assignment.publications.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-stone-100 pt-3">
            {assignment.publications.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <span>
                  {p.class.name} · 截止 {formatDate(p.dueAt)} · {p._count.submissions} 份提交
                </span>
                <Link
                  href={`/teacher/assignments/${assignment.id}/submissions?pub=${p.id}`}
                  className="text-teal-700 underline"
                >
                  查看提交 →
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
