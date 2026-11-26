import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { isUniqueViolation, parseBody, requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

const name = z.string().trim().min(1).max(100);

export const GET = withErrors(async (req: Request) => {
  await requireAdmin(req);
  return Response.json({ departments: await prisma.department.findMany({ orderBy: { id: "asc" } }) });
});

export const POST = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const b = await parseBody(req, z.object({ name }));
  try {
    const department = await prisma.department.create({ data: { name: b.name } });
    return Response.json({ department }, { status: 201 });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "department name already exists");
    throw e;
  }
});

export const PATCH = withErrors(async (req: Request) => {
  await requireAdmin(req);
  const b = await parseBody(
    req,
    z.object({ id: z.number().int(), name: name.optional(), active: z.boolean().optional() }),
  );
  if (!(await prisma.department.findUnique({ where: { id: b.id } }))) throw new HttpError(404, "department not found");
  try {
    const department = await prisma.department.update({
      where: { id: b.id },
      data: { name: b.name, active: b.active },
    });
    return Response.json({ department });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "department name already exists");
    throw e;
  }
});
