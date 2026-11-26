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
  // warnings
  | "PROGRESS_MISMATCH"
  | "PHASE_NO_TASKS"
  | "TASK_OUTSIDE_PHASE"
  | "NEXT_ACTION_INCOMPLETE"
  | "DECISION_OVERDUE"
  | "PROGRESS_UNCHANGED"
  | "REPORT_DATE_FUTURE"
  | "REPORT_DATE_PREVIOUS_WEEK";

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
