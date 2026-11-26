import type { Role } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { hashPassword, passwordSchema } from "../lib/password";

export interface UserUpdate {
  role?: Role;
  departmentId?: number | null;
  active?: boolean;
  password?: string;
}

const select = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  departmentId: true,
  active: true,
  lastLoginAt: true,
} as const;

/**
 * Update a user. A password change or deactivation also bumps sessionVersion and revokes the
 * user's active API tokens, atomically. Throws (ZodError) when the password breaks the shared rules.
 */
export async function updateUser(id: number, u: UserUpdate) {
  const password = u.password === undefined ? undefined : passwordSchema.parse(u.password);
  const revoke = password !== undefined || u.active === false;
  const passwordHash = password === undefined ? undefined : await hashPassword(password);
  const [user] = await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        role: u.role,
        departmentId: u.departmentId,
        active: u.active,
        passwordHash,
        sessionVersion: revoke ? { increment: 1 } : undefined,
      },
      select,
    }),
    ...(revoke
      ? [prisma.apiToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ]);
  return user;
}

export const setPassword = (userId: number, plain: string) => updateUser(userId, { password: plain });
export const deactivateUser = (userId: number) => updateUser(userId, { active: false });
