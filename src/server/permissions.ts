import type { Role } from "@prisma/client";

export interface Submitter {
  id: number;
  role: Role;
  departmentId: number | null;
}

/** Spec 5.2.0: who may submit a report for a work (existing, or new in the file's department). */
export function canSubmit(
  user: Submitter,
  existing: { managerId: number; departmentId: number } | null,
  fileDepartmentId: number,
): boolean {
  if (user.role === "ADMIN") return true;
  if (user.role !== "MANAGER") return false;
  if (existing) return existing.managerId === user.id || user.departmentId === existing.departmentId;
  return user.departmentId === fileDepartmentId;
}
