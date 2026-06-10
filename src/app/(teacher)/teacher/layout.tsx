import { requireTeacher } from "@/server/authz";
import { AppShell } from "@/components/app-shell";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const teacher = await requireTeacher();
  return (
    <AppShell
      userName={`${teacher.name}（教师）`}
      navLinks={[
        { href: "/teacher", label: "工作台" },
        { href: "/teacher/classes", label: "班级" },
        { href: "/teacher/assignments", label: "作业" },
        { href: "/teacher/assignments/new", label: "+ AI 出题" },
      ]}
    >
      {children}
    </AppShell>
  );
}
