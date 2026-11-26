import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { submitReport, type SubmitResult } from "@/server/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 1024 * 1024;
const MAX_MULTIPART_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 20;

const tooBig = (name?: string) =>
  new HttpError(413, `ไฟล์${name ? ` ${name}` : ""}ใหญ่เกิน 1 MB — file exceeds the 1 MB limit`);

function checkContentLength(req: Request, cap: number) {
  const len = Number(req.headers.get("content-length"));
  if (Number.isFinite(len) && len > cap) throw new HttpError(413, "request body too large");
}

/** Read the body, aborting with 413 as soon as more than `cap` bytes arrive (content-length may be absent or wrong). */
async function readCapped(req: Request, cap: number): Promise<Buffer> {
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => {});
      throw new HttpError(413, "request body too large — ขนาดข้อมูลที่ส่งใหญ่เกินกำหนด");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export const POST = withErrors(async (req: Request) => {
  const user = await requireUser(req);
  const dryRun = new URL(req.url).searchParams.get("dry_run") === "1";
  const now = new Date();
  const rawType = req.headers.get("content-type") ?? "";
  const type = rawType.toLowerCase();

  if (type.startsWith("text/markdown")) {
    checkContentLength(req, MAX_BYTES);
    const text = (await readCapped(req, MAX_BYTES)).toString("utf8");
    const result = await submitReport(text, user, { dryRun, now });
    return Response.json(result, { status: result.accepted ? 200 : 422 });
  }

  if (type.startsWith("multipart/form-data")) {
    checkContentLength(req, MAX_MULTIPART_BYTES);
    const buf = await readCapped(req, MAX_MULTIPART_BYTES);
    const form = await new Response(new Uint8Array(buf), { headers: { "content-type": rawType } }).formData().catch(() => {
      throw new HttpError(400, "invalid multipart body");
    });
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (files.length === 0) throw new HttpError(400, "no files: send one or more parts named 'files'");
    if (files.length > MAX_FILES) throw new HttpError(413, `ส่งไฟล์ได้ไม่เกิน ${MAX_FILES} ไฟล์ต่อครั้ง`);
    for (const f of files) if (f.size > MAX_BYTES) throw tooBig(f.name);
    const results: SubmitResult[] = [];
    for (const f of files) {
      try {
        results.push(await submitReport(await f.text(), user, { dryRun, now, fileName: f.name }));
      } catch (e) {
        console.error(`ingest failed for ${f.name}`, e);
        results.push({
          accepted: false,
          file: f.name,
          work_id: null,
          week: null,
          version: null,
          reportId: null,
          progress: null,
          errors: [
            { line: null, code: "INTERNAL", message: "เกิดข้อผิดพลาดภายในระบบขณะบันทึกไฟล์นี้ — ลองส่งใหม่อีกครั้ง หากยังไม่ได้ให้แจ้งผู้ดูแลระบบ" },
          ],
          warnings: [],
        });
      }
    }
    return Response.json({ results });
  }

  throw new HttpError(415, "unsupported content type: use text/markdown or multipart/form-data");
});
