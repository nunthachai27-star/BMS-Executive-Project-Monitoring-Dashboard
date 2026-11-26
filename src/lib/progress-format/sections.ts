import type { RootContent } from "mdast";
import { nodeText, readTable } from "./markdown";
import {
  SEVERITIES,
  type ChangeLogEntry,
  type ChecklistItem,
  type Decision,
  type DecisionStatus,
  type Diagnostic,
  type Issue,
  type IssueStatus,
  type NextAction,
  type Section,
  type Severity,
  type Summary,
  type Testing,
} from "./types";

export interface SectionResult<T> {
  value: T;
  errors: Diagnostic[];
  warnings: Diagnostic[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISSUE_STATUSES = ["OPEN", "BLOCKED", "RESOLVED"] as const;
const DECISION_STATUSES = ["PENDING", "DECIDED"] as const;

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

// ---------------------------------------------------------------- Summary

const isWs = (c: string | undefined): boolean => c !== undefined && c.trim() === "";

/** Hand-parsed `- [ ] text` list item (no regex backtracking). Input must be trimmed. */
export function parseListItem(t: string): { done: boolean; rest: string } | null {
  if (t.length === 0 || !"-*+".includes(t[0]) || !isWs(t[1])) return null;
  let i = 1;
  while (isWs(t[i])) i++;
  let done = false;
  if (t[i] === "[" && t[i + 2] === "]" && isWs(t[i + 3]) && " xX".includes(t[i + 1])) {
    done = t[i + 1] !== " ";
    i += 3;
    while (isWs(t[i])) i++;
  }
  return { done, rest: t.slice(i).trim() };
}

function stripTrailingHashes(s: string): string {
  let end = s.length;
  while (end > 0 && s[end - 1] === "#") end--;
  return s.slice(0, end);
}

function parseNextAction(
  raw: string,
  done: boolean,
  line: number,
): { action: NextAction; warning: Diagnostic | null } {
  const sep = raw.includes(" — ") ? " — " : " - ";
  const parts = raw.split(sep).map((p) => p.trim());
  let text = parts[0];
  let owner: string | null = null;
  let due: string | null = null;
  if (parts.length >= 3) {
    text = parts.slice(0, -2).join(" - ");
    owner = parts[parts.length - 2] || null;
    const d = parts[parts.length - 1];
    due = isRealDate(d) ? d : null;
  } else if (parts.length === 2) {
    if (DATE_RE.test(parts[1])) due = isRealDate(parts[1]) ? parts[1] : null;
    else owner = parts[1] || null;
  }
  const missing = !owner && !due ? "ผู้รับผิดชอบและวันที่" : !owner ? "ผู้รับผิดชอบ" : "วันที่ (YYYY-MM-DD)";
  const warning: Diagnostic | null =
    owner && due
      ? null
      : {
          line,
          code: "NEXT_ACTION_INCOMPLETE",
          message: `Next Action "${text}" ไม่มี${missing} ให้เขียนในรูปแบบ - [ ] งาน — ผู้รับผิดชอบ — YYYY-MM-DD`,
        };
  return { action: { text, owner, due, done, line }, warning };
}

export function parseSummary(section: Section): SectionResult<Summary> {
  const errors: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const lines = section.markdown.split("\n");
  const buckets: Record<string, { line: number; lines: { text: string; line: number }[] }> = {};
  let current: string | null = null;
  let fence = false;
  lines.forEach((text, i) => {
    if (i === 0) return;
    const line = section.line + i;
    const trimmed = text.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) fence = !fence;
    if (!fence && /^###\s/.test(trimmed)) {
      const k = stripTrailingHashes(trimmed.slice(3)).trim().replace(/\s+/g, " ").toLowerCase();
      current = ["problem", "solution", "result", "next action"].includes(k) ? k : null;
      if (current && !buckets[current]) buckets[current] = { line, lines: [] };
      return;
    }
    if (current) buckets[current].lines.push({ text, line });
  });

  const body = (k: string) => (buckets[k]?.lines.map((l) => l.text).join("\n") ?? "").trim();
  const names: [string, string][] = [
    ["problem", "Problem"],
    ["solution", "Solution"],
    ["result", "Result"],
  ];
  for (const [k, label] of names) {
    if (body(k) === "") {
      errors.push({
        line: buckets[k]?.line ?? section.line,
        code: "SUMMARY_EMPTY",
        message: `หัวข้อ "### ${label}" ใน Summary ว่างหรือไม่มี ให้เขียนข้อความ ถ้าไม่มีให้เขียนว่า "ไม่มี"`,
      });
    }
  }

  const nextActions: NextAction[] = [];
  for (const l of buckets["next action"]?.lines ?? []) {
    const item = parseListItem(l.text.trim());
    if (!item || item.rest === "") continue;
    const { action, warning } = parseNextAction(item.rest, item.done, l.line);
    nextActions.push(action);
    if (warning) warnings.push(warning);
  }

  return {
    value: { problem: body("problem"), solution: body("solution"), result: body("result"), nextActions },
    errors,
    warnings,
  };
}

// ------------------------------------------------------- Issues / Decisions

function checkDue(raw: string, line: number, errors: Diagnostic[], what: string): string | null {
  const v = raw.trim();
  if (v === "") return null;
  if (!isRealDate(v)) {
    errors.push({
      line,
      code: "DATE_INVALID",
      message: `วันที่ Due ของ ${what} ต้องเป็นรูปแบบ YYYY-MM-DD (ค.ศ.) หรือเว้นว่าง (ค่าที่พบ: "${v}")`,
    });
    return null;
  }
  return v;
}

function checkEnum<T extends string>(
  raw: string,
  values: readonly T[],
  column: string,
  what: string,
  line: number,
  errors: Diagnostic[],
): T | null {
  const v = raw.trim();
  if (!(values as readonly string[]).includes(v)) {
    errors.push({
      line,
      code: "ENUM_INVALID",
      message: `คอลัมน์ ${column} ของ ${what} ต้องเป็นหนึ่งใน ${values.join(", ")} (ค่าที่พบ: "${v}") ให้แก้ให้ตรงตัวพิมพ์ใหญ่`,
    });
    return null;
  }
  return v as T;
}

function checkId(
  id: string,
  seen: Set<string>,
  line: number,
  sectionName: string,
  example: string,
  errors: Diagnostic[],
): void {
  if (id === "") {
    errors.push({ line, code: "FIELD_REQUIRED", message: `แถวใน ${sectionName} ไม่มี ID ให้ใส่รหัส เช่น ${example}` });
  } else if (seen.has(id)) {
    errors.push({ line, code: "ID_DUPLICATE", message: `ID "${id}" ใน ${sectionName} ซ้ำกัน ให้เปลี่ยนเป็นรหัสที่ไม่ซ้ำ` });
  }
  seen.add(id);
}

export function parseIssues(section: Section): SectionResult<Issue[]> {
  const errors: Diagnostic[] = [];
  const t = readTable(section.nodes, ["id", "issue", "impact", "owner", "status", "due"], section.line);
  errors.push(...t.errors);
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const row of t.rows) {
    const id = row.cells["id"].trim();
    const what = `Issue ${id || "(ไม่มี ID)"}`;
    const before = errors.length;
    checkId(id, seen, row.line, "Issues", "ISS-001", errors);
    const impact = checkEnum<Severity>(row.cells["impact"], SEVERITIES, "Impact", what, row.line, errors);
    const status = checkEnum<IssueStatus>(row.cells["status"], ISSUE_STATUSES, "Status", what, row.line, errors);
    const due = checkDue(row.cells["due"], row.line, errors, what);
    if (errors.length === before && impact && status) {
      issues.push({
        id,
        issue: row.cells["issue"].trim(),
        impact,
        owner: row.cells["owner"].trim(),
        status,
        due,
        line: row.line,
      });
    }
  }
  return { value: issues, errors, warnings: [] };
}

export function parseDecisions(section: Section, reportDate: string | null): SectionResult<Decision[]> {
  const errors: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const t = readTable(section.nodes, ["id", "topic", "options", "owner", "due", "status"], section.line);
  errors.push(...t.errors);
  const seen = new Set<string>();
  const decisions: Decision[] = [];
  for (const row of t.rows) {
    const id = row.cells["id"].trim();
    const what = `Decision ${id || "(ไม่มี ID)"}`;
    const before = errors.length;
    checkId(id, seen, row.line, "Decisions", "DEC-001", errors);
    const status = checkEnum<DecisionStatus>(row.cells["status"], DECISION_STATUSES, "Status", what, row.line, errors);
    const due = checkDue(row.cells["due"], row.line, errors, what);
    if (errors.length === before && status) {
      decisions.push({
        id,
        topic: row.cells["topic"].trim(),
        options: row.cells["options"].trim(),
        owner: row.cells["owner"].trim(),
        due,
        status,
        line: row.line,
      });
      if (status === "PENDING" && due && reportDate && due < reportDate) {
        warnings.push({
          line: row.line,
          code: "DECISION_OVERDUE",
          message: `Decision ${id} ยัง PENDING และเลยกำหนด ${due} แล้ว ให้ตัดสินใจแล้วเปลี่ยนเป็น DECIDED หรือเลื่อนวันที่`,
        });
      }
    }
  }
  return { value: decisions, errors, warnings };
}

// ------------------------------------------------------------------ Testing

function listItems(node: RootContent): string[] {
  if (node.type !== "list") return [];
  return node.children.map((li) => nodeText(li).trim()).filter(Boolean);
}

export function parseTesting(section: Section): SectionResult<Testing | null> {
  const errors: Diagnostic[] = [];
  const t = readTable(section.nodes, ["total", "passed", "failed", "pending"], section.line);
  errors.push(...t.errors);
  if (t.errors.length || t.rows.length === 0) return { value: null, errors, warnings: [] };
  const row = t.rows[0];
  const nums: Record<string, number> = {};
  for (const k of ["total", "passed", "failed", "pending"]) {
    const raw = row.cells[k].trim();
    if (!/^\d+$/.test(raw)) {
      errors.push({
        line: row.line,
        code: "FIELD_REQUIRED",
        message: `ค่า ${k} ในตาราง Testing ต้องเป็นจำนวนเต็มไม่ติดลบ (ค่าที่พบ: "${raw}")`,
      });
    }
    nums[k] = parseInt(raw, 10);
  }
  if (errors.length) return { value: null, errors, warnings: [] };
  const { total, passed, failed, pending } = nums;
  if (passed + failed + pending !== total) {
    errors.push({
      line: row.line,
      code: "TESTING_SUM",
      message: `Passed + Failed + Pending = ${passed + failed + pending} ไม่เท่ากับ Total (${total}) ให้แก้ตัวเลขในตาราง Testing ให้รวมกันได้ Total`,
    });
    return { value: null, errors, warnings: [] };
  }
  const executed = passed + failed;
  return {
    value: {
      total,
      passed,
      failed,
      pending,
      passRate: executed > 0 ? (passed * 100) / executed : null,
      passRateOfTotal: total > 0 ? (passed * 100) / total : null,
      executedRate: total > 0 ? (executed * 100) / total : null,
      notes: section.nodes.flatMap(listItems),
    },
    errors,
    warnings: [],
  };
}

// --------------------------------------------------------------- Checklists

/** List items of a section, line by line via parseListItem (items without a checkbox count as not done). */
export function parseChecklist(section: Section): ChecklistItem[] {
  const out: ChecklistItem[] = [];
  let fence = false;
  section.markdown.split("\n").forEach((text, i) => {
    if (i === 0) return;
    const trimmed = text.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      fence = !fence;
      return;
    }
    if (fence) return;
    const item = parseListItem(trimmed);
    if (item && item.rest !== "") out.push({ text: item.rest, done: item.done, line: section.line + i });
  });
  return out;
}

// --------------------------------------------------------------- Change Log

export function parseChangeLog(section: Section): SectionResult<ChangeLogEntry[]> {
  const t = readTable(section.nodes, ["date", "version", "change"], section.line);
  return {
    value: t.rows.map((r) => ({
      date: r.cells["date"].trim(),
      version: r.cells["version"].trim(),
      change: r.cells["change"].trim(),
    })),
    errors: t.errors,
    warnings: [],
  };
}
