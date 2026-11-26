import type { ProgressResult } from "./phases";
import type { RootContent } from "mdast";

export const WORK_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "WAITING_INFO",
  "WAITING_DECISION",
  "DONE",
  "CANCELLED",
] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const MODULE_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "ON_TRACK", "AT_RISK", "BLOCKED", "DONE"] as const;
export type ModuleStatus = (typeof MODULE_STATUSES)[number];

export interface ChecklistItem {
  text: string;
  done: boolean;
  line: number;
}

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Severity = (typeof SEVERITIES)[number];

export type DiagnosticCode =
  // errors
  | "FRONT_MATTER_MISSING"
  | "FORMAT_UNSUPPORTED"
  | "FIELD_REQUIRED"
  | "ENUM_INVALID"
  | "DATE_INVALID"
  | "DATE_ORDER"
  | "WORK_ID_INVALID"
  | "SECTION_REQUIRED"
  | "SECTION_DUPLICATE"
  | "WORK_INACTIVE"
  | "SUMMARY_EMPTY"
  | "WEIGHT_SUM"
  | "PHASE_DUPLICATE"
  | "PHASE_UNKNOWN"
  | "ID_DUPLICATE"
  | "TESTING_SUM"
  | "TABLE_COLUMNS"
  | "DEPARTMENT_UNKNOWN"
  | "FORBIDDEN"
  | "REPORT_TOO_OLD"
  | "REPORT_DATE_FUTURE_WEEK"
  | "INTERNAL"
  // warnings
  | "PROGRESS_MISMATCH"
  | "PHASE_NO_TASKS"
  | "TASK_OUTSIDE_PHASE"
  | "NEXT_ACTION_INCOMPLETE"
  | "DECISION_OVERDUE"
  | "PROGRESS_UNCHANGED"
  | "REPORT_DATE_FUTURE"
  | "REPORT_DATE_PREVIOUS_WEEK"
  | "DEPARTMENT_MISMATCH"
  | "MODULE_STATUS_UNKNOWN";

/** message is Thai and says how to fix the problem */
export interface Diagnostic {
  line: number | null;
  code: DiagnosticCode;
  message: string;
}

export interface Meta {
  format: string;
  workId: string;
  title: string;
  department: string;
  project: string | null;
  workstream: string | null;
  owner: string;
  coOwners: string[];
  reportDate: string;
  startDate: string;
  dueDate: string;
  status: WorkStatus;
  risk: Severity;
  impact: string | null;
}

export interface Section {
  /** normalised lower-case title (map key) */
  title: string;
  /** original heading text */
  heading: string;
  /** 1-based file line of the heading */
  line: number;
  /** nodes after the heading up to the next depth-2 heading; positions are file lines */
  nodes: RootContent[];
  /** raw markdown of the section, heading line included */
  markdown: string;
}

export interface TableRow {
  line: number;
  /** keys = header text lower-cased, trimmed */
  cells: Record<string, string>;
}

export interface NextAction {
  text: string;
  owner: string | null;
  due: string | null;
  done: boolean;
  line: number;
}

export interface Summary {
  problem: string;
  solution: string;
  result: string;
  nextActions: NextAction[];
}

export type IssueStatus = "OPEN" | "BLOCKED" | "RESOLVED";
export type DecisionStatus = "PENDING" | "DECIDED";

export interface Issue {
  id: string;
  issue: string;
  impact: Severity;
  owner: string;
  status: IssueStatus;
  due: string | null;
  line: number;
}

export interface Decision {
  id: string;
  topic: string;
  options: string;
  owner: string;
  due: string | null;
  status: DecisionStatus;
  line: number;
}

export interface Testing {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  /** passed/(passed+failed)*100, null when the divisor is 0 */
  passRate: number | null;
  /** passed/total*100, null when total is 0 */
  passRateOfTotal: number | null;
  /** (passed+failed)/total*100, null when total is 0 */
  executedRate: number | null;
  notes: string[];
}

export interface ChangeLogEntry {
  date: string;
  version: string;
  change: string;
}

export interface ParsedReport {
  meta: Meta;
  progress: ProgressResult;
  summary: Summary;
  issues: Issue[];
  decisions: Decision[];
  testing: Testing | null;
  changeLog: ChangeLogEntry[];
  thisWeek: ChecklistItem[];
  nextWeek: ChecklistItem[];
  releaseReadiness: { items: ChecklistItem[]; percent: number | null } | null;
  extraSections: { heading: string; markdown: string }[];
  preambleMarkdown: string;
}

export interface ParseResult {
  /** null iff errors.length > 0 */
  report: ParsedReport | null;
  errors: Diagnostic[];
  warnings: Diagnostic[];
}
