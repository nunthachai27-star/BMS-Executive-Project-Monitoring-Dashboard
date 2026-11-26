/* User management.
 *   npm run user add <username> <role> [department]   (prompts for password)
 *   npm run user passwd <username>                    (prompts for password)
 *   npm run user disable <username>
 * USER_PASSWORD env var may be used instead of the prompt (non-interactive).
 */
import { Role } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { hashPassword, passwordSchema } from "../src/lib/password";
import { deactivateUser, setPassword } from "../src/server/users";
import * as readline from "node:readline";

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
  const r = passwordSchema.safeParse(pw);
  if (!r.success) fail(r.error.issues[0].message);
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
          passwordHash: await hashPassword(await readPassword()),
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
      const target = await prisma.user.findUnique({ where: { username } });
      if (!target) fail(`ไม่พบผู้ใช้ "${username}"`);
      await setPassword(target.id, await readPassword());
      console.log(`[user] เปลี่ยนรหัสผ่านของ "${username}" แล้ว`);
      break;
    }
    case "disable": {
      if (!username) fail("ใช้: npm run user disable <username>");
      const target = await prisma.user.findUnique({ where: { username } });
      if (!target) fail(`ไม่พบผู้ใช้ "${username}"`);
      await deactivateUser(target.id);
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
