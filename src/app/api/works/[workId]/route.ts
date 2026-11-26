import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { getWorkDetail } from "@/server/weekView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request, ctx: { params: { workId: string } }) => {
  await requireUser(req);
  let id: string;
  try {
    id = decodeURIComponent(ctx.params.workId);
  } catch {
    throw new HttpError(404, "not found");
  }
  const detail = await getWorkDetail(id);
  if (!detail) throw new HttpError(404, "not found");
  return Response.json(detail);
});
