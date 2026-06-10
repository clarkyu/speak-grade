"use client";

import { useActionState } from "react";
import { joinClass } from "@/server/actions/classes";
import { Button, Card, Input, Label } from "@/components/ui";

export default function JoinClassPage() {
  const [state, action, pending] = useActionState(joinClass, undefined);

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-2xl font-bold">加入班级</h1>
      <Card>
        {state?.error && (
          <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">{state.error}</p>
        )}
        {state && "joined" in state && state.joined && (
          <p className="mb-3 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">
            已加入「{state.joined}」！
          </p>
        )}
        <form action={action} className="space-y-4">
          <div>
            <Label htmlFor="inviteCode">邀请码</Label>
            <Input
              id="inviteCode"
              name="inviteCode"
              required
              placeholder="向老师索要 8 位邀请码"
              className="font-mono uppercase tracking-widest"
              maxLength={8}
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "加入中…" : "加入"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
