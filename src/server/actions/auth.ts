"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { signIn } from "@/lib/auth";

const registerSchema = z.object({
  email: z.string().email("邮箱格式不正确"),
  password: z.string().min(8, "密码至少 8 位"),
  name: z.string().min(1, "请输入姓名").max(50),
  role: z.enum(["TEACHER", "STUDENT"]),
});

export async function registerUser(_prev: { error?: string } | undefined, formData: FormData) {
  const parsed = registerSchema.safeParse({
    email: String(formData.get("email") ?? "").toLowerCase().trim(),
    password: formData.get("password"),
    name: formData.get("name"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "输入有误" };
  }
  const { email, password, name, role } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: "该邮箱已注册" };

  const passwordHash = await bcrypt.hash(password, 10);
  await db.user.create({ data: { email, passwordHash, name, role } });

  await signIn("credentials", {
    email,
    password,
    redirectTo: role === "TEACHER" ? "/teacher" : "/student",
  });
  return {};
}
