import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyToken } from "@/lib/tokens";
import { auth } from "@/auth";

export type AuthUser = { id: number; username: string; role: Role; departmentId: number | null };

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(req: Request): Promise<AuthUser> {
  const header = req.headers.get("authorization");
  if (header) {
    const m = /^Bearer\s+(\S+)$/i.exec(header);
    const v = m ? await verifyToken(m[1]) : null;
    if (!v) throw new HttpError(401, "invalid token");
    return v;
  }
  const session = await auth();
  const su = session?.user as { id?: string } | undefined;
  const id = Number(su?.id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2 ** 31) throw new HttpError(401, "unauthorized");
  // Trust the DB, not JWT claims: disabled users / changed roles take effect immediately.
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || !u.active) throw new HttpError(401, "unauthorized");
  return { id: u.id, username: u.username, role: u.role, departmentId: u.departmentId };
}

export function requireRole(user: AuthUser, ...roles: Role[]): void {
  if (!roles.includes(user.role)) throw new HttpError(403, "forbidden");
}
