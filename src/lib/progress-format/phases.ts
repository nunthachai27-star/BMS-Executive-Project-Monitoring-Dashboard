import { MODULE_STATUSES, type Diagnostic, type ModuleStatus, type Section } from "./types";
import { nodeText, readTable } from "./markdown";

export interface PhaseResult {
  name: string;
  weight: number;
  declared: number | null;
  total: number;
  done: number;
  /** unrounded 0-100 */
  computed: number;
  /** true when the phase has no tasks and the declared value is used */
  selfAssessed: boolean;
  /** YYYY-MM-DD from the optional Start column */
  start: string | null;
  /** YYYY-MM-DD from the optional End column */
  end: string | null;
  modules: {
    name: string | null;
    total: number;
    done: number;
    status: ModuleStatus;
    /** true when the heading carried an explicit " — STATUS" suffix */
    statusExplicit: boolean;
  }[];
  line: number;
}

export interface ProgressResult {
  phases: PhaseResult[];
  overall: number;
  declaredOverall: number | null;
  tasksOutsidePhase: number;
  errors: Diagnostic[];
  warnings: Diagnostic[];
}

const MISMATCH_THRESHOLD = 10;

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

const MODULE_SEP = " — ";

function isAllCapsToken(t: string): boolean {
  let letter = false;
  for (const c of t) {
    if (c >= "A" && c <= "Z") letter = true;
    else if (!((c >= "0" && c <= "9") || c === "_")) return false;
  }
  return letter;
}

/**
 * Split "Name — STATUS" on the last em-dash. Only a MODULE_STATUSES tail (case-insensitive) is a status;
 * any other tail stays part of the name. Near-misses (AT RISK, ON_HOLD) also warn.
 */
function splitModuleHeading(
  text: string,
  line: number | null,
  warnings: Diagnostic[],
): { name: string; status: ModuleStatus | null } {
  const at = text.lastIndexOf(MODULE_SEP);
  if (at < 0) return { name: text, status: null };
  const tail = text.slice(at + MODULE_SEP.length).trim();
  const known = MODULE_STATUSES.find((m) => m === tail.toUpperCase());
  if (known) return { name: text.slice(0, at).trim(), status: known };
  const folded = tail.toUpperCase().split(" ").join("_").split("-").join("_");
  const nearMiss = (MODULE_STATUSES as readonly string[]).includes(folded) || (tail.includes("_") && isAllCapsToken(tail));
  if (nearMiss) {
    warnings.push({
      line,
      code: "MODULE_STATUS_UNKNOWN",
      message: `สถานะโมดูล "${tail}" ในหัวข้อ "#### ${text}" ไม่ใช่ค่าที่รองรับ ระบบจึงถือเป็นส่วนของชื่อโมดูลและคำนวณสถานะให้เอง ค่าที่ใช้ได้: ${MODULE_STATUSES.join(", ")} (บรรทัด ${line ?? "-"})`,
    });
  }
  return { name: text, status: null };
}

function readDateCell(
  raw: string | undefined,
  column: string,
  phase: string,
  line: number,
  errors: Diagnostic[],
): string | null {
  const v = (raw ?? "").trim();
  if (v === "") return null;
  if (!isRealDate(v)) {
    errors.push({
      line,
      code: "DATE_INVALID",
      message: `วันที่ ${column} ของ Phase "${phase}" ต้องเป็นรูปแบบ YYYY-MM-DD (ค.ศ.) หรือเว้นว่าง (ค่าที่พบ: "${v}")`,
    });
    return null;
  }
  return v;
}

function key(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function parseInteger(cell: string): number | null {
  const m = /^(\d+)\s*%?$/.exec(cell.trim());
  return m ? parseInt(m[1], 10) : null;
}

/** Checked state of every checkbox list item at any depth. */
function collectCheckboxes(node: any, out: boolean[] = []): boolean[] {
  if (node.type === "listItem" && node.checked !== null && node.checked !== undefined) {
    out.push(node.checked === true);
  }
  if (Array.isArray(node.children)) for (const c of node.children) collectCheckboxes(c, out);
  return out;
}

export function computeProgress(phasesSection: Section, tasksSection: Section): ProgressResult {
  const errors: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const phases: PhaseResult[] = [];
  const byKey = new Map<string, PhaseResult>();

  const table = readTable(phasesSection.nodes, ["phase", "weight"], phasesSection.line);
  errors.push(...table.errors);

  let weightsValid = true;
  for (const row of table.rows) {
    const name = (row.cells["phase"] ?? "").trim().replace(/\s+/g, " ");
    const weight = parseInteger(row.cells["weight"] ?? "");
    if (weight === null) {
      weightsValid = false;
      errors.push({
        line: row.line,
        code: "WEIGHT_SUM",
        message: `น้ำหนัก (Weight) ของ Phase "${name}" ต้องเป็นจำนวนเต็ม อาจมี % ต่อท้าย เช่น 40 หรือ 40% (ค่าที่พบ: "${row.cells["weight"] ?? ""}")`,
      });
      continue;
    }
    const progressCell = (row.cells["progress"] ?? "").trim();
    let declared: number | null = null;
    if (progressCell !== "") {
      declared = parseInteger(progressCell);
      if (declared === null) {
        warnings.push({
          line: row.line,
          code: "PROGRESS_MISMATCH",
          message: `ค่า Progress ของ Phase "${name}" ต้องเป็นจำนวนเต็ม อาจมี % ต่อท้าย (ค่าที่พบ: "${progressCell}") ระบบจึงไม่ใช้ค่านี้`,
        });
      }
    }
    if (byKey.has(key(name))) {
      errors.push({
        line: row.line,
        code: "PHASE_DUPLICATE",
        message: `Phase "${name}" ซ้ำกับแถวก่อนหน้า ให้ลบหรือเปลี่ยนชื่อแถวที่ซ้ำ`,
      });
      continue;
    }
    const p: PhaseResult = {
      name,
      weight,
      declared,
      total: 0,
      done: 0,
      computed: 0,
      selfAssessed: false,
      start: readDateCell(row.cells["start"], "Start", name, row.line, errors),
      end: readDateCell(row.cells["end"], "End", name, row.line, errors),
      modules: [],
      line: row.line,
    };
    if (p.start && p.end && p.end < p.start) {
      errors.push({
        line: row.line,
        code: "DATE_ORDER",
        message: `Phase "${name}" มี End (${p.end}) ก่อน Start (${p.start}) ให้แก้วันที่ให้ถูกลำดับ`,
      });
    }
    phases.push(p);
    byKey.set(key(name), p);
  }

  if (weightsValid && table.errors.length === 0 && phases.length > 0) {
    const sum = phases.reduce((s, p) => s + p.weight, 0);
    if (sum !== 100) {
      errors.push({
        line: phasesSection.line,
        code: "WEIGHT_SUM",
        message: `น้ำหนักของทุก Phase รวมกันได้ ${sum} แต่ต้องเท่ากับ 100 ให้ปรับค่า Weight ในตาราง Phases`,
      });
    }
  }

  // Walk the Tasks section
  let currentPhase: PhaseResult | null = null;
  let inUnknownPhase = false;
  let moduleName: string | null = null;
  let moduleStatus: ModuleStatus | null = null;
  let outside = 0;
  let outsideLine: number | null = null;

  for (const node of tasksSection.nodes) {
    if (node.type === "heading" && node.depth === 3) {
      const name = nodeText(node).trim().replace(/\s+/g, " ");
      currentPhase = byKey.get(key(name)) ?? null;
      moduleName = null;
      moduleStatus = null;
      inUnknownPhase = currentPhase === null;
      if (inUnknownPhase) {
        errors.push({
          line: node.position?.start.line ?? null,
          code: "PHASE_UNKNOWN",
          message: `หัวข้อ "### ${name}" ในส่วน Tasks ไม่มีในตาราง Phases ให้เพิ่ม Phase นี้ในตารางหรือแก้ชื่อให้ตรงกัน`,
        });
      }
      continue;
    }
    if (node.type === "heading" && node.depth === 4) {
      const split = splitModuleHeading(
        nodeText(node).trim().replace(/\s+/g, " "),
        node.position?.start.line ?? null,
        warnings,
      );
      moduleName = split.name;
      moduleStatus = split.status;
      continue;
    }
    if (inUnknownPhase) continue;
    const checks = collectCheckboxes(node);
    if (checks.length === 0) continue;
    if (!currentPhase) {
      outside += checks.length;
      outsideLine ??= node.position?.start.line ?? null;
      continue;
    }
    let mod = currentPhase.modules.find((m) => m.name === moduleName);
    if (!mod) {
      mod = {
        name: moduleName,
        total: 0,
        done: 0,
        status: moduleStatus ?? "IN_PROGRESS",
        statusExplicit: moduleStatus !== null,
      };
      currentPhase.modules.push(mod);
    }
    for (const c of checks) {
      mod.total++;
      currentPhase.total++;
      if (c) {
        mod.done++;
        currentPhase.done++;
      }
    }
  }

  if (outside > 0) {
    warnings.push({
      line: outsideLine,
      code: "TASK_OUTSIDE_PHASE",
      message: `พบ checkbox ${outside} รายการที่อยู่นอก Phase ใด ๆ ระบบไม่นับรายการเหล่านี้ ให้ย้ายไปไว้ใต้หัวข้อ ### ชื่อ Phase`,
    });
  }

  for (const p of phases) {
    for (const m of p.modules) {
      if (!m.statusExplicit) m.status = m.done === m.total ? "DONE" : m.done === 0 ? "NOT_STARTED" : "IN_PROGRESS";
    }
  }

  // Compute
  const perPhaseWarnings: Diagnostic[] = [];
  for (const p of phases) {
    if (p.total > 0) {
      p.computed = (p.done / p.total) * 100;
      if (p.declared !== null && Math.abs(p.declared - p.computed) > MISMATCH_THRESHOLD) {
        perPhaseWarnings.push({
          line: p.line,
          code: "PROGRESS_MISMATCH",
          message: `Phase "${p.name}" ระบุ Progress ${p.declared}% แต่คำนวณจาก checkbox ได้ ${Math.round(p.computed)}% ให้ตรวจสอบตัวเลขหรือติ๊ก checkbox ให้ตรงความจริง`,
        });
      }
    } else {
      p.selfAssessed = true;
      p.computed = p.declared ?? 0;
      perPhaseWarnings.push({
        line: p.line,
        code: "PHASE_NO_TASKS",
        message: `Phase "${p.name}" ไม่มี checkbox ระบบใช้ค่า Progress ที่ระบุ (${p.computed}%) ให้เพิ่มรายการงานใต้ ### ${p.name} เพื่อให้คำนวณอัตโนมัติ`,
      });
    }
  }
  // order: per-phase in table order, then overall
  warnings.push(...perPhaseWarnings);

  const overall = phases.reduce((s, p) => s + (p.weight * p.computed) / 100, 0);
  const declaredOverall =
    phases.length > 0 && phases.every((p) => p.declared !== null)
      ? phases.reduce((s, p) => s + (p.weight * (p.declared as number)) / 100, 0)
      : null;
  if (declaredOverall !== null && Math.abs(declaredOverall - overall) > MISMATCH_THRESHOLD) {
    warnings.push({
      line: phasesSection.line,
      code: "PROGRESS_MISMATCH",
      message: `Progress รวมที่ระบุในตาราง (${Math.round(declaredOverall)}%) ต่างจากที่คำนวณจาก checkbox (${Math.round(overall)}%) มากกว่า ${MISMATCH_THRESHOLD} จุด ให้ตรวจสอบตาราง Phases`,
    });
  }

  return { phases, overall, declaredOverall, tasksOutsidePhase: outside, errors, warnings };
}
