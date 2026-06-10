"use client";

import { useActionState } from "react";
import { submitSubmission } from "@/server/actions/submissions";
import { Button, Card } from "@/components/ui";

/** Pre-submit checklist: per-question status at a glance, then one-way submit. */
export function SubmitPanel({
  submissionId,
  total,
  answered,
}: {
  submissionId: string;
  total: number;
  answered: number;
}) {
  const [state, action, pending] = useActionState(submitSubmission, undefined);
  const ready = answered === total;

  return (
    <Card className={ready ? "border-teal-300" : "border-amber-200"}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium">
            {ready ? "全部题目已作答 ✓" : `已作答 ${answered} / ${total} 题`}
          </p>
          <p className="text-xs text-stone-400">
            提交后将开始 AI 评阅，提交后不可修改。
          </p>
          {state?.error && <p className="mt-1 text-sm text-red-600">{state.error}</p>}
        </div>
        <form action={action}>
          <input type="hidden" name="submissionId" value={submissionId} />
          <Button type="submit" size="lg" disabled={!ready || pending}>
            {pending ? "提交中…" : "确认提交"}
          </Button>
        </form>
      </div>
    </Card>
  );
}
