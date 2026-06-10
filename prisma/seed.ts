import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  const password = await bcrypt.hash("password123", 10);

  const teacher = await db.user.upsert({
    where: { email: "teacher@example.com" },
    update: {},
    create: { email: "teacher@example.com", passwordHash: password, name: "王老师", role: "TEACHER" },
  });
  const s1 = await db.user.upsert({
    where: { email: "student1@example.com" },
    update: {},
    create: { email: "student1@example.com", passwordHash: password, name: "小明", role: "STUDENT" },
  });
  const s2 = await db.user.upsert({
    where: { email: "student2@example.com" },
    update: {},
    create: { email: "student2@example.com", passwordHash: password, name: "小红", role: "STUDENT" },
  });

  const cls = await db.class.upsert({
    where: { inviteCode: "DEMO2333" },
    update: {},
    create: { name: "初二（3）班", gradeLevel: "初二", inviteCode: "DEMO2333", teacherId: teacher.id },
  });
  for (const s of [s1, s2]) {
    await db.enrollment.upsert({
      where: { classId_studentId: { classId: cls.id, studentId: s.id } },
      update: {},
      create: { classId: cls.id, studentId: s.id },
    });
  }
  console.log("Seeded: teacher@example.com / student1@example.com / student2@example.com (password123), class invite DEMO2333");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
