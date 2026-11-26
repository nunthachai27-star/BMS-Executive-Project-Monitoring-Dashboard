import { requireUser } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { currentWeekKey } from "@/lib/week";
import { getWeekView } from "@/server/weekView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request) => {
  await requireUser(req);
  const now = new Date();
  const view = await getWeekView(currentWeekKey(now), {}, now);
  return Response.json({ week: view.week, works: view.works });
});
