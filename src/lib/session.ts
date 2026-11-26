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
    const u = await prisma.user.findUniqueOrThrow({ where: { id: v.id } });
    return { id: u.id, username: u.username, role: u.role, departmentId: u.departmentId };
  }
  const session = await auth();
  const su = session?.user as
    | { id?: string; name?: string | null; role?: Role; departmentId?: number | null }
    | undefined;
  if (!su?.id || !su.role) throw new HttpError(401, "unauthorized");
  return {
    id: Number(su.id),
    username: su.name ?? "",
    role: su.role,
    departmentId: su.departmentId ?? null,
  };
}

export function requireRole(user: AuthUser, ...roles: Role[]): void {
  if (!roles.includes(user.role)) throw new HttpError(403, "forbidden");
}
