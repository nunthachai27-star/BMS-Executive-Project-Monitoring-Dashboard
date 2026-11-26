/* Create the first ADMIN from ADMIN_USERNAME / ADMIN_PASSWORD, only when the User table is empty. */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { validateAdminPassword } from "../src/lib/bootstrapPassword";

const prisma = new PrismaClient();

async function main() {
  const count = await prisma.user.count();
  if (count > 0) {
    console.log(`[bootstrap] มีผู้ใช้ ${count} คนอยู่แล้ว — ข้าม`);
    return;
  }
  const username = (process.env.ADMIN_USERNAME || "").trim();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!username || !password) {
    console.log("[bootstrap] ยังไม่มีผู้ใช้ และไม่ได้ตั้ง ADMIN_USERNAME / ADMIN_PASSWORD");
    return;
  }
  const problem = validateAdminPassword(password);
  if (problem) {
    console.error(`[bootstrap] ${problem}`);
    process.exitCode = 1;
    return;
  }
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword(password),
      displayName: username,
      role: "ADMIN",
    },
  });
  console.log(`[bootstrap] สร้างผู้ดูแลระบบ "${username}" แล้ว`);
}

main()
  .catch((e) => {
    console.error("[bootstrap]", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
