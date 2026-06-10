import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Button } from "@/components/ui";

export default async function Home() {
  const session = await auth();
  if (session?.user) {
    redirect(session.user.role === "TEACHER" ? "/teacher" : "/student");
  }
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 text-3xl text-white">
        🎙️
      </div>
      <div>
        <h1 className="text-3xl font-bold">SpeakGrade 口语作业</h1>
        <p className="mt-2 max-w-md text-stone-500">
          教师用 AI 生成口语作业并发布到班级，学生录音作答，AI 自动评阅，教师复核后发布成绩。
        </p>
      </div>
      <div className="flex gap-3">
        <Link href="/login">
          <Button size="lg">登录</Button>
        </Link>
        <Link href="/register">
          <Button size="lg" variant="outline">
            注册
          </Button>
        </Link>
      </div>
      <p className="max-w-sm text-xs text-stone-400">
        学生的录音仅本班教师可以收听，平台不会将录音用于其他用途。详见
        <Link href="/privacy" className="underline">
          隐私说明
        </Link>
        。
      </p>
    </main>
  );
}
