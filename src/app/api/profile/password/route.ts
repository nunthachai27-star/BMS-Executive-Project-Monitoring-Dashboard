import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError, requireSession } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { checkPassword } from "@/lib/credentials";
import { hashPassword, passwordSchema } from "@/lib/password";
import { parseBody } from "@/lib/admin";
import { reserveAttempt, clearAttempts } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req: Request) => {
  const user = await requireSession(req);
  const key = `pwchange:${user.id}`;
  // Reserve synchronously before any await so parallel requests cannot bypass the cap.
  if (!reserveAttempt(key)) throw new HttpError(429, "ใส่รหัสผ่านปัจจุบันผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่");
  const b = await parseBody(req, z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }));
  if (!(await checkPassword(user.username, b.currentPassword))) {
    throw new HttpError(403, "รหัสผ่านปัจจุบันไม่ถูกต้อง");
  }
  clearAttempts(key);
  // New hash + bump sessionVersion + revoke all API tokens, atomically.
  const passwordHash = await hashPassword(b.newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    }),
    prisma.apiToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return Response.json({ ok: true });
});
