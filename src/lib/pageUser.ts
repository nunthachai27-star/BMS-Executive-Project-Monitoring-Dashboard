import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/session";

/** Server-component twin of requireUser: session id, re-validated against the DB. */
export async function getPageUser(): Promise<AuthUser & { displayName: string }> {
  const session = await auth();
  const id = Number((session?.user as { id?: string } | undefined)?.id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2 ** 31) redirect("/login");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || !u.active) redirect("/login");
  return { id: u.id, username: u.username, role: u.role, departmentId: u.departmentId, displayName: u.displayName };
}
