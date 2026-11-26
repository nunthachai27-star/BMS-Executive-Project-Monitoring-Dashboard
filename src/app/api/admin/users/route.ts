import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { hashPassword, passwordSchema } from "@/lib/password";
import { assertActiveDepartment, isUniqueViolation, parseBody, requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

const select = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  departmentId: true,
  active: true,
  lastLoginAt: true,
} as const;

const role = z.enum(["EXEC", "MANAGER", "ADMIN"]);

export const GET = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const users = await prisma.user.findMany({ select, orderBy: { id: "asc" } });
  return Response.json({ users });
});

export const POST = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const b = await parseBody(
    req,
    z.object({
      username: z.string().trim().min(1).max(100),
      displayName: z.string().trim().min(1).max(200),
      role,
      departmentId: z.number().int().nullable().optional(),
      password: passwordSchema,
    }),
  );
  if (b.departmentId != null) await assertActiveDepartment(b.departmentId);
  try {
    const user = await prisma.user.create({
      data: {
        username: b.username,
        displayName: b.displayName,
        role: b.role,
        departmentId: b.departmentId ?? null,
        passwordHash: await hashPassword(b.password),
      },
      select,
    });
    return Response.json({ user }, { status: 201 });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "username already exists");
    throw e;
  }
});

export const PATCH = withErrors(async (req: Request) => {
  const admin = await requireAdmin(req);
  const b = await parseBody(
    req,
    z.object({
      id: z.number().int(),
      role: role.optional(),
      departmentId: z.number().int().nullable().optional(),
      active: z.boolean().optional(),
      password: passwordSchema.optional(),
    }),
  );
  if (b.id === admin.id && (b.active === false || (b.role !== undefined && b.role !== "ADMIN"))) {
    throw new HttpError(400, "cannot deactivate or demote yourself");
  }
  if (!(await prisma.user.findUnique({ where: { id: b.id } }))) throw new HttpError(404, "user not found");
  if (b.departmentId != null) await assertActiveDepartment(b.departmentId);
  const revoke = b.password !== undefined || b.active === false;
  // Password reset / deactivation also bumps sessionVersion and revokes API tokens, atomically.
  const [user] = await prisma.$transaction([
    prisma.user.update({
      where: { id: b.id },
      data: {
        role: b.role,
        departmentId: b.departmentId,
        active: b.active,
        passwordHash: b.password ? await hashPassword(b.password) : undefined,
        sessionVersion: revoke ? { increment: 1 } : undefined,
      },
      select,
    }),
    ...(revoke
      ? [prisma.apiToken.updateMany({ where: { userId: b.id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ]);
  return Response.json({ user });
});
