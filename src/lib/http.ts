import { HttpError } from "@/lib/session";

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;
type Wrapped<C> = (req: Request, ctx?: C) => Promise<Response>;

/** Convert thrown HttpError into a JSON `{ error }` response. */
export function withErrors<C>(handler: Handler<C>): Wrapped<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx as C);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      throw e;
    }
  };
}
