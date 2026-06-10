"use client";

import { useActionState } from "react";
import { publishAssignmentAction } from "@/server/actions/assignments";
import { Button, Input, Label, Select } from "@/components/ui";

export function PublishForm({
  assignmentId,
  classes,
}: {
  assignmentId: string;
  classes: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(publishAssignmentAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <div className="flex-1">
        <Label htmlFor="classId">班级</Label>
        <Select id="classId" name="classId" required>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex-1">
        <Label htmlFor="dueAt">截止时间（可选）</Label>
        <Input id="dueAt" name="dueAt" type="datetime-local" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "发布中…" : "发布"}
      </Button>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
