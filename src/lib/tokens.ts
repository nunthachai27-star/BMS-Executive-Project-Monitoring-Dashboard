import { createHash, randomBytes } from "node:crypto";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createToken(
  userId: number,
  label: string,
): Promise<{ id: number; token: string }> {
  const token = "bmsp_" + randomBytes(32).toString("base64url");
  const row = await prisma.apiToken.create({
    data: { userId, label, tokenHash: hashToken(token) },
  });
  return { id: row.id, token };
}

export async function verifyToken(
  token: string,
): Promise<{ id: number; username: string; role: Role; departmentId: number | null } | null> {
  if (!token.startsWith("bmsp_")) return null;
  const row = await prisma.apiToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!row || row.revokedAt || !row.user.active) return null;
  // best-effort
  prisma.apiToken
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});
  return { id: row.user.id, username: row.user.username, role: row.user.role, departmentId: row.user.departmentId };
}

export async function revokeToken(userId: number, tokenId: number): Promise<boolean> {
  const res = await prisma.apiToken.updateMany({
    where: { id: tokenId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count > 0;
}
