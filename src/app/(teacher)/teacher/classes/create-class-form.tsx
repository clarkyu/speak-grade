"use client";

import { useActionState } from "react";
import { createClass } from "@/server/actions/classes";
import { Button, Card, Input, Label } from "@/components/ui";

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClass, undefined);
  return (
    <Card>
      <h2 className="mb-3 font-semibold">创建班级</h2>
      {state?.error && <p className="mb-2 text-sm text-red-600">{state.error}</p>}
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Label htmlFor="name">班级名称</Label>
          <Input id="name" name="name" required placeholder="如：初二（3）班" />
        </div>
        <div className="flex-1">
          <Label htmlFor="gradeLevel">年级（可选）</Label>
          <Input id="gradeLevel" name="gradeLevel" placeholder="如：初二" />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "创建中…" : "创建"}
        </Button>
      </form>
    </Card>
  );
}
