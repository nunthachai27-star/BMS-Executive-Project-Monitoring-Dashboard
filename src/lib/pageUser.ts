import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/session";

/** Server-component twin of requireUser: session id, re-validated against the DB. */
export async function getPageUser(): Promise<AuthUser & { displayName: string }> {
  const session = await auth();
  const su = session?.user as { id?: string; sessionVersion?: number } | undefined;
  const id = Number(su?.id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2 ** 31) redirect("/logout");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || !u.active || su?.sessionVersion !== u.sessionVersion) redirect("/logout");
  return { id: u.id, username: u.username, role: u.role, departmentId: u.departmentId, displayName: u.displayName };
}
