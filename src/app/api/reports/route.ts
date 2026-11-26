import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { submitReport } from "@/server/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 1024 * 1024;

const tooBig = (name?: string) =>
  new HttpError(413, `ไฟล์${name ? ` ${name}` : ""}ใหญ่เกิน 1 MB — file exceeds the 1 MB limit`);

export const POST = withErrors(async (req: Request) => {
  const user = await requireUser(req);
  const dryRun = new URL(req.url).searchParams.get("dry_run") === "1";
  const now = new Date();
  const type = (req.headers.get("content-type") ?? "").toLowerCase();

  if (type.startsWith("text/markdown")) {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BYTES) throw tooBig();
    const result = await submitReport(text, user, { dryRun, now });
    return Response.json(result, { status: result.accepted ? 200 : 422 });
  }

  if (type.startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => {
      throw new HttpError(400, "invalid multipart body");
    });
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (files.length === 0) throw new HttpError(400, "no files: send one or more parts named 'files'");
    for (const f of files) if (f.size > MAX_BYTES) throw tooBig(f.name);
    const results = [];
    for (const f of files) {
      results.push(await submitReport(await f.text(), user, { dryRun, now, fileName: f.name }));
    }
    return Response.json({ results });
  }

  throw new HttpError(415, "unsupported content type: use text/markdown or multipart/form-data");
});
