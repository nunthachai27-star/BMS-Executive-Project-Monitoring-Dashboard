import { requireUser, HttpError } from "@/lib/session";
import { revokeToken } from "@/lib/tokens";
import { withErrors } from "@/lib/http";

export const dynamic = "force-dynamic";

export const DELETE = withErrors(async (req: Request, ctx: { params: { id: string } }) => {
  const user = await requireUser(req);
  const id = Number(ctx.params.id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2 ** 31) throw new HttpError(404, "token not found");
  if (!(await revokeToken(user.id, id))) throw new HttpError(404, "token not found");
  return Response.json({ ok: true });
});
