import { requireStudent } from "@/server/authz";
import { AppShell } from "@/components/app-shell";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const student = await requireStudent();
  return (
    <AppShell
      userName={`${student.name}（学生）`}
      navLinks={[
        { href: "/student", label: "我的作业" },
        { href: "/student/join", label: "加入班级" },
      ]}
    >
      {children}
    </AppShell>
  );
}
