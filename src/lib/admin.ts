import type { ZodTypeAny, z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError, requireRole, requireSession, type AuthUser } from "@/lib/session";

export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await requireSession(req);
  requireRole(user, "ADMIN");
  return user;
}

export async function parseBody<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  const r = schema.safeParse(await req.json().catch(() => null));
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, i ? `${i.path.join(".") || "body"}: ${i.message}` : "invalid body");
  }
  return r.data;
}

export async function assertActiveDepartment(id: number): Promise<void> {
  const d = await prisma.department.findUnique({ where: { id } });
  if (!d || !d.active) throw new HttpError(400, "department not found or inactive");
}

export const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
