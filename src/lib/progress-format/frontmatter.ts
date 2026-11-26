import matter from "gray-matter";
import { z } from "zod";
import { normalise } from "./markdown";
import {
  SEVERITIES,
  WORK_STATUSES,
  type Diagnostic,
  type DiagnosticCode,
  type Meta,
} from "./types";

const FORMAT = "bms-progress/1";

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

type Params = { dc: DiagnosticCode };
const fail = (ctx: z.RefinementCtx, dc: DiagnosticCode, message: string) =>
  ctx.addIssue({ code: z.ZodIssueCode.custom, message, params: { dc } satisfies Params });

const reqStr = (key: string) =>
  z
    .string({ required_error: `ต้องระบุช่อง ${key}`, invalid_type_error: `ช่อง ${key} ต้องเป็นข้อความ` })
    .trim()
    .min(1, `ต้องระบุช่อง ${key}`);

const dateField = (key: string) =>
  reqStr(key).superRefine((v, ctx) => {
    if (!isRealDate(v)) fail(ctx, "DATE_INVALID", `ช่อง ${key} ต้องเป็นรูปแบบ YYYY-MM-DD (ค.ศ.) เช่น 2026-11-26`);
  });

const enumField = (key: string, values: readonly string[]) =>
  reqStr(key).superRefine((v, ctx) => {
    if (!values.includes(v)) fail(ctx, "ENUM_INVALID", `ช่อง ${key} ต้องเป็นหนึ่งใน ${values.join(", ")}`);
  });

const optStr = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null));

const schema = z
  .object({
    format: reqStr("format").superRefine((v, ctx) => {
      if (v !== FORMAT) fail(ctx, "FORMAT_UNSUPPORTED", `ช่อง format ต้องเป็น ${FORMAT} (พบ ${v})`);
    }),
    work_id: reqStr("work_id").superRefine((v, ctx) => {
      if (!/^[A-Z0-9-]{3,40}$/.test(v))
        fail(ctx, "WORK_ID_INVALID", "ช่อง work_id ต้องใช้ A-Z 0-9 และ - ยาว 3–40 ตัว เช่น HF-ATLAS-RAM");
    }),
    title: reqStr("title"),
    department: reqStr("department"),
    project: optStr,
    workstream: optStr,
    owner: reqStr("owner"),
    co_owners: z
      .union([z.array(z.union([z.string(), z.number()])), z.string(), z.null()])
      .optional()
      .transform((v) =>
        v == null ? [] : (Array.isArray(v) ? v : [v]).map((x) => String(x).trim()).filter(Boolean),
      ),
    report_date: dateField("report_date"),
    start_date: dateField("start_date"),
    due_date: dateField("due_date"),
    status: enumField("status", WORK_STATUSES),
    risk: enumField("risk", SEVERITIES),
    impact: optStr,
  })
  .superRefine((v, ctx) => {
    if (isRealDate(v.start_date) && isRealDate(v.due_date) && v.due_date < v.start_date)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["due_date"],
        message: "due_date ต้องไม่ก่อน start_date ให้แก้วันที่ให้ถูกลำดับ",
        params: { dc: "DATE_ORDER" } satisfies Params,
      });
  });

/** Convert YAML-coerced Date objects back to YYYY-MM-DD; stringify bare scalars. */
function sanitise(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v instanceof Date && !isNaN(v.getTime())) out[k] = v.toISOString().slice(0, 10);
    else if ((typeof v === "number" || typeof v === "boolean") && k !== "co_owners") out[k] = String(v);
    else out[k] = v;
  }
  return out;
}

export function parseFrontMatter(src: string): {
  meta: Meta | null;
  body: string;
  bodyStartLine: number;
  errors: Diagnostic[];
} {
  const text = normalise(src);
  const lines = text.split("\n");
  const missing = (message: string) => ({
    meta: null,
    body: text,
    bodyStartLine: 1,
    errors: [{ line: 1, code: "FRONT_MATTER_MISSING" as const, message }],
  });

  if (lines[0].trimEnd() !== "---")
    return missing("ไฟล์ต้องขึ้นต้นด้วย front matter ที่ครอบด้วย --- ในบรรทัดแรก ดูตัวอย่างใน PROGRESS-TEMPLATE.md");
  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trimEnd() === "---") {
      close = i;
      break;
    }
  }
  if (close < 0) return missing("front matter ไม่มี --- ปิดท้าย ให้เพิ่มบรรทัด --- หลังช่องสุดท้าย");

  const fmLines = lines.slice(1, close);
  const body = lines.slice(close + 1).join("\n");
  const bodyStartLine = close + 2;
  const keyLine = (key: string): number => {
    const i = fmLines.findIndex((l) => l.startsWith(key + ":") || l.startsWith(key + " :"));
    return i >= 0 ? i + 2 : 1;
  };

  let data: Record<string, unknown>;
  try {
    // empty options object: gray-matter only caches (forever) when called without options
    data = matter(text, {}).data;
  } catch (e) {
    return {
      meta: null,
      body,
      bodyStartLine,
      errors: [
        {
          line: 1,
          code: "FRONT_MATTER_MISSING",
          message: `อ่าน YAML ใน front matter ไม่ได้ (${(e as Error).message.split("\n")[0]}) ให้ตรวจรูปแบบ key: value`,
        },
      ],
    };
  }

  const parsed = schema.safeParse(sanitise(data ?? {}));
  if (!parsed.success) {
    const errors: Diagnostic[] = parsed.error.issues.map((issue) => ({
      line: keyLine(String(issue.path[0] ?? "")),
      code: (issue as { params?: Params }).params?.dc ?? "FIELD_REQUIRED",
      message: issue.message,
    }));
    return { meta: null, body, bodyStartLine, errors };
  }

  const v = parsed.data;
  const meta: Meta = {
    format: v.format,
    workId: v.work_id,
    title: v.title,
    department: v.department,
    project: v.project,
    workstream: v.workstream,
    owner: v.owner,
    coOwners: v.co_owners,
    reportDate: v.report_date,
    startDate: v.start_date,
    dueDate: v.due_date,
    status: v.status as Meta["status"],
    risk: v.risk as Meta["risk"],
    impact: v.impact,
  };
  return { meta, body, bodyStartLine, errors: [] };
}
