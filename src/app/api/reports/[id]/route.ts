import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request, ctx: { params: { id: string } }) => {
  await requireUser(req);
  const raw = ctx.params.id;
  const id = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(id) || id <= 0 || id >= 2 ** 31) throw new HttpError(404, "not found");
  const report = await prisma.report.findUnique({
    where: { id },
    include: { work: true, submittedBy: { select: { id: true, username: true, displayName: true } } },
  });
  if (!report) throw new HttpError(404, "not found");
  return Response.json({ report });
});
