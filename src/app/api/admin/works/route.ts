import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { assertActiveDepartment, parseBody, requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const works = await prisma.work.findMany({
    select: {
      workId: true,
      title: true,
      active: true,
      departmentId: true,
      managerId: true,
      department: { select: { name: true } },
      manager: { select: { username: true, displayName: true } },
    },
    orderBy: { workId: "asc" },
  });
  return Response.json({ works });
});

export const PATCH = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const b = await parseBody(
    req,
    z.object({
      workId: z.string().min(1),
      managerId: z.number().int().optional(),
      departmentId: z.number().int().optional(),
      active: z.boolean().optional(),
    }),
  );
  const work = await prisma.work.findUnique({ where: { workId: b.workId } });
  if (!work) throw new HttpError(404, "work not found");
  if (b.managerId !== undefined) {
    const m = await prisma.user.findUnique({ where: { id: b.managerId } });
    if (!m || !m.active || (m.role !== "MANAGER" && m.role !== "ADMIN")) {
      throw new HttpError(400, "manager must be an active MANAGER or ADMIN user");
    }
  }
  if (b.departmentId !== undefined) await assertActiveDepartment(b.departmentId);
  const updated = await prisma.work.update({
    where: { id: work.id },
    data: { managerId: b.managerId, departmentId: b.departmentId, active: b.active },
    select: { workId: true, title: true, active: true, departmentId: true, managerId: true },
  });
  return Response.json({ work: updated });
});
