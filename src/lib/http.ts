import { HttpError } from "@/lib/session";

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Convert thrown HttpError into a JSON `{ error }` response. */
export function withErrors<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      throw e;
    }
  };
}
