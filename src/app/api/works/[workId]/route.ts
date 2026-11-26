import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { getWorkDetail } from "@/server/weekView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request, ctx: { params: { workId: string } }) => {
  await requireUser(req);
  const detail = await getWorkDetail(decodeURIComponent(ctx.params.workId));
  if (!detail) throw new HttpError(404, "not found");
  return Response.json(detail);
});
