"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerUser } from "@/server/actions/auth";
import { Button, Card, Input, Label, Select } from "@/components/ui";

export default function RegisterPage() {
  const [state, action, pending] = useActionState(registerUser, undefined);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-bold">注册账号</h1>
        {state?.error && (
          <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">{state.error}</p>
        )}
        <form action={action} className="mt-4 space-y-4">
          <div>
            <Label htmlFor="role">我是</Label>
            <Select id="role" name="role" defaultValue="STUDENT" required>
              <option value="STUDENT">学生</option>
              <option value="TEACHER">教师</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="name">姓名</Label>
            <Input id="name" name="name" required maxLength={50} placeholder="真实姓名" />
          </div>
          <div>
            <Label htmlFor="email">邮箱</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div>
            <Label htmlFor="password">密码（至少 8 位）</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "注册中…" : "注册"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-500">
          已有账号？{" "}
          <Link href="/login" className="text-teal-700 underline">
            登录
          </Link>
        </p>
      </Card>
    </main>
  );
}
