import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { getReportVersion, parseReportParam } from "@/server/weekView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request, ctx: { params: { workId: string } }) => {
  await requireUser(req);
  const workId = ctx.params.workId;
  const rid = parseReportParam(new URL(req.url).searchParams.get("report"));
  if (rid === "invalid") throw new HttpError(404, "not found");
  const r = await getReportVersion(workId, rid);
  if (!r) throw new HttpError(404, "not found");
  const safeId = workId.replace(/[^A-Za-z0-9._-]/g, "_");
  return new Response(r.rawMarkdown, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `inline; filename="${safeId}-${r.week}-v${r.version}.md"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
