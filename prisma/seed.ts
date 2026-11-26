import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEPARTMENTS = ["Health Flow", "BMS Development", "Smart Innovation", "Infra / Support", "งานอื่น ๆ"];

async function main() {
  for (const name of DEPARTMENTS) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`[seed] departments: ${DEPARTMENTS.length}`);
}

main()
  .catch((e) => {
    console.error("[seed]", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
