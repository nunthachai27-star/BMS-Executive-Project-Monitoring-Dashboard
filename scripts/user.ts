/* User management.
 *   npm run user add <username> <role> [department]   (prompts for password)
 *   npm run user passwd <username>                    (prompts for password)
 *   npm run user disable <username>
 * USER_PASSWORD env var may be used instead of the prompt (non-interactive).
 */
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import * as readline from "node:readline";

const prisma = new PrismaClient();
const COST = 12;
const MIN_LENGTH = 8;

function fail(msg: string): never {
  console.error(`[user] ${msg}`);
  process.exit(1);
}

/** Prompt without echoing input. */
function promptPassword(label: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const w = rl as unknown as { _writeToOutput: (s: string) => void };
    w._writeToOutput = (s: string) => {
      if (s.includes(label)) process.stdout.write(s);
    };
    rl.question(label, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function readPassword(): Promise<string> {
  const pw = process.env.USER_PASSWORD ?? (await promptPassword("รหัสผ่าน: "));
  if (pw.length < MIN_LENGTH) fail(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_LENGTH} ตัวอักษร`);
  return pw;
}

async function main() {
  const [cmd, username, arg3, arg4] = process.argv.slice(2);
  switch (cmd) {
    case "add": {
      if (!username || !arg3) fail("ใช้: npm run user add <username> <EXEC|MANAGER|ADMIN> [department]");
      const role = arg3.toUpperCase();
      if (!(role in Role)) fail("role ต้องเป็น EXEC, MANAGER หรือ ADMIN");
      if (await prisma.user.findUnique({ where: { username } })) fail(`มีผู้ใช้ "${username}" อยู่แล้ว`);
      let departmentId: number | null = null;
      if (arg4) {
        const dept = await prisma.department.findUnique({ where: { name: arg4 } });
        if (!dept) fail(`ไม่พบแผนก "${arg4}"`);
        departmentId = dept.id;
      }
      await prisma.user.create({
        data: {
          username,
          passwordHash: await bcrypt.hash(await readPassword(), COST),
          displayName: username,
          role: role as Role,
          departmentId,
        },
      });
      console.log(`[user] เพิ่ม "${username}" (${role}) แล้ว`);
      break;
    }
    case "passwd": {
      if (!username) fail("ใช้: npm run user passwd <username>");
      if (!(await prisma.user.findUnique({ where: { username } }))) fail(`ไม่พบผู้ใช้ "${username}"`);
      await prisma.user.update({
        where: { username },
        data: { passwordHash: await bcrypt.hash(await readPassword(), COST) },
      });
      console.log(`[user] เปลี่ยนรหัสผ่านของ "${username}" แล้ว`);
      break;
    }
    case "disable": {
      if (!username) fail("ใช้: npm run user disable <username>");
      if (!(await prisma.user.findUnique({ where: { username } }))) fail(`ไม่พบผู้ใช้ "${username}"`);
      await prisma.user.update({ where: { username }, data: { active: false } });
      console.log(`[user] ปิดการใช้งานของ "${username}" แล้ว`);
      break;
    }
    default:
      fail("คำสั่ง: add | passwd | disable");
  }
}

main()
  .catch((e) => fail(e instanceof Error ? e.message : String(e)))
  .finally(() => prisma.$disconnect());
