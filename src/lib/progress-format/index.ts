import { parseFrontMatter } from "./frontmatter";
import { normalise, splitSections } from "./markdown";
import { computeProgress, type ProgressResult } from "./phases";
import { parseChangeLog, parseChecklist, parseDecisions, parseIssues, parseSummary, parseTesting } from "./sections";
import type { Diagnostic, ParseResult } from "./types";

export * from "./types";
export type { PhaseResult } from "./phases";

const KNOWN = ["phases", "tasks", "summary", "issues", "decisions", "testing", "change log", "this week", "next week", "release readiness"];

interface Group {
  line: number;
  errors: Diagnostic[];
  warnings: Diagnostic[];
}

export function parseProgressReport(markdown: string): ParseResult {
  const src = normalise(markdown);
  const fm = parseFrontMatter(src);
  const { sections, duplicates, firstSectionLine } = splitSections(fm.body, fm.bodyStartLine);
  const groups: Group[] = [];
  const missing: Diagnostic[] = [];
  const dupWarnings: Diagnostic[] = [];

  for (const d of duplicates) {
    const known = KNOWN.includes(d.title);
    (known ? missing : dupWarnings).push({
      line: d.line,
      code: "SECTION_DUPLICATE",
      message: `หัวข้อ "## ${d.heading}" ซ้ำ (พบที่บรรทัด ${d.firstLine} และบรรทัด ${d.line}) ${
        known ? "ให้รวมเนื้อหาไว้ในหัวข้อเดียวหรือลบหัวข้อที่ซ้ำ" : "ระบบใช้หัวข้อแรกและไม่นับหัวข้อที่ซ้ำ"
      }`,
    });
  }

  for (const [key, label] of [
    ["phases", "Phases"],
    ["tasks", "Tasks"],
    ["summary", "Summary"],
  ] as const) {
    if (!sections.has(key)) {
      missing.push({
        line: null,
        code: "SECTION_REQUIRED",
        message: `ไม่พบหัวข้อ "## ${label}" ซึ่งเป็นหัวข้อบังคับ ให้เพิ่มหัวข้อนี้ตามแม่แบบ PROGRESS-TEMPLATE.md`,
      });
    }
  }

  const phases = sections.get("phases");
  const tasks = sections.get("tasks");
  let progress: ProgressResult | null = null;
  if (phases && tasks) {
    progress = computeProgress(phases, tasks);
    groups.push({ line: Math.min(phases.line, tasks.line), errors: progress.errors, warnings: progress.warnings });
  }

  const summarySection = sections.get("summary");
  const summary = summarySection ? parseSummary(summarySection) : null;
  if (summary && summarySection) groups.push({ line: summarySection.line, ...summary });

  const issuesSection = sections.get("issues");
  const issues = issuesSection ? parseIssues(issuesSection) : null;
  if (issues && issuesSection) groups.push({ line: issuesSection.line, ...issues });

  const decisionsSection = sections.get("decisions");
  const decisions = decisionsSection
    ? parseDecisions(decisionsSection, fm.meta?.reportDate ?? null)
    : null;
  if (decisions && decisionsSection) groups.push({ line: decisionsSection.line, ...decisions });

  const testingSection = sections.get("testing");
  const testing = testingSection ? parseTesting(testingSection) : null;
  if (testing && testingSection) groups.push({ line: testingSection.line, ...testing });

  const logSection = sections.get("change log");
  const changeLog = logSection ? parseChangeLog(logSection) : null;
  if (changeLog && logSection) groups.push({ line: logSection.line, ...changeLog });

  const thisWeekSec = sections.get("this week");
  const nextWeekSec = sections.get("next week");
  const releaseSec = sections.get("release readiness");
  const thisWeek = thisWeekSec ? parseChecklist(thisWeekSec) : [];
  const nextWeek = nextWeekSec ? parseChecklist(nextWeekSec) : [];
  const releaseItems = releaseSec ? parseChecklist(releaseSec) : null;

  groups.sort((a, b) => a.line - b.line);
  const errors = [...fm.errors, ...missing, ...groups.flatMap((g) => g.errors)];
  const warnings = [...dupWarnings, ...groups.flatMap((g) => g.warnings)];

  if (errors.length > 0 || !fm.meta || !progress || !summary) {
    return { report: null, errors, warnings };
  }

  // cut at the first section heading's AST position (a "## " inside a code fence is not a heading)
  const preambleMarkdown = (
    firstSectionLine === null
      ? fm.body
      : fm.body
          .split("\n")
          .slice(0, firstSectionLine - fm.bodyStartLine)
          .join("\n")
  ).trim();

  return {
    report: {
      meta: fm.meta,
      progress,
      summary: summary.value,
      issues: issues?.value ?? [],
      decisions: decisions?.value ?? [],
      testing: testing?.value ?? null,
      changeLog: changeLog?.value ?? [],
      thisWeek,
      nextWeek,
      releaseReadiness: releaseItems
        ? {
            items: releaseItems,
            percent:
              releaseItems.length > 0
                ? (releaseItems.filter((i) => i.done).length * 100) / releaseItems.length
                : null,
          }
        : null,
      extraSections: [...sections.values()]
        .filter((s) => !KNOWN.includes(s.title))
        .map((s) => ({ heading: s.heading, markdown: s.markdown })),
      preambleMarkdown,
    },
    errors,
    warnings,
  };
}
