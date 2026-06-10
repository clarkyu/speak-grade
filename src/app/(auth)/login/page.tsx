import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, auth } from "@/lib/auth";
import { Button, Card, Input, Label } from "@/components/ui";

export const metadata = { title: "登录" };

async function loginAction(formData: FormData) {
  "use server";
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/",
    });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?error=1");
    throw e;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <h1 className="text-xl font-bold">登录 SpeakGrade</h1>
        {error && (
          <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">
            邮箱或密码错误
          </p>
        )}
        <form action={loginAction} className="mt-4 space-y-4">
          <div>
            <Label htmlFor="email">邮箱</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div>
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </div>
          <Button type="submit" className="w-full">
            登录
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-500">
          还没有账号？{" "}
          <Link href="/register" className="text-teal-700 underline">
            注册
          </Link>
        </p>
      </Card>
    </main>
  );
}
