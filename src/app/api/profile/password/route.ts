import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError, requireUser } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { checkPassword } from "@/lib/credentials";
import { hashPassword, passwordSchema } from "@/lib/password";
import { parseBody } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req: Request) => {
  const user = await requireUser(req);
  const b = await parseBody(req, z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }));
  if (!(await checkPassword(user.username, b.currentPassword))) {
    throw new HttpError(403, "current password is incorrect");
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(b.newPassword) } });
  return Response.json({ ok: true });
});
