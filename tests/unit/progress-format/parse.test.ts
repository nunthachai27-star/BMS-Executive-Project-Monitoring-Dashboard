import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseProgressReport } from "@/lib/progress-format";

const read = (n: string) => fs.readFileSync(path.join(__dirname, "../../fixtures", n), "utf8");
const example = read("example.md");
const template = read("template.md");

const codes = (ds: { code: string }[]) => ds.map((d) => d.code);

describe("parseProgressReport", () => {
  it("parses example end-to-end", () => {
    const r = parseProgressReport(example);
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBe(3);
    const rep = r.report!;
    expect(rep.issues.length).toBe(3);
    expect(rep.issues[0]).toMatchObject({ id: "ISS-001", impact: "HIGH", status: "BLOCKED", due: "2026-11-30" });
    expect(rep.issues[1].due).toBeNull();
    expect(rep.decisions[0].status).toBe("PENDING");
    expect(rep.testing).toMatchObject({ total: 80, passed: 42, failed: 8, pending: 30, passRate: 84, executedRate: 62.5 });
    expect(rep.testing!.notes.length).toBe(3);
    expect(rep.summary.nextActions.length).toBe(5);
    expect(rep.summary.nextActions[0]).toMatchObject({ owner: "Product Owner", due: "2026-11-30", done: false });
    expect(rep.changeLog.length).toBe(3);
    expect(rep.extraSections).toEqual([]);
    expect(rep.preambleMarkdown).toContain("ติดตามผู้ป่วย HomeCare");
    expect(rep.meta.workId).toBe("HF-ATLAS-RAM");
  });

  it("accepts the blank template", () => {
    const r = parseProgressReport(template);
    expect(r.errors).toEqual([]);
    expect(r.report!.issues).toEqual([]);
    expect(r.report!.decisions).toEqual([]);
    expect(r.report!.testing!.passRate).toBeNull();
    expect(r.report!.testing!.executedRate).toBeNull();
  });

  it("handles CRLF and BOM", () => {
    const r = parseProgressReport("\uFEFF" + example.replace(/\n/g, "\r\n"));
    expect(r.errors).toEqual([]);
    expect(r.report!.issues.length).toBe(3);
  });

  it("requires the Summary section", () => {
    const r = parseProgressReport(example.replace("## Summary", "## Sammary"));
    expect(codes(r.errors)).toContain("SECTION_REQUIRED");
    expect(r.report).toBeNull();
  });

  it("flags an empty Problem", () => {
    const r = parseProgressReport(template.replace("### Problem\nไม่มี\n", "### Problem\n\n"));
    expect(codes(r.errors)).toEqual(["SUMMARY_EMPTY"]);
  });

  it("flags invalid issue impact", () => {
    const r = parseProgressReport(example.replace("| HIGH | Product |", "| URGENT | Product |"));
    expect(codes(r.errors)).toEqual(["ENUM_INVALID"]);
    expect(r.errors[0].line).not.toBeNull();
  });

  it("flags duplicate issue ids", () => {
    const r = parseProgressReport(example.replace("ISS-002", "ISS-001"));
    expect(codes(r.errors)).toEqual(["ID_DUPLICATE"]);
  });

  it("flags Testing sum mismatch", () => {
    const r = parseProgressReport(example.replace("| 80 | 42 | 8 | 30 |", "| 80 | 42 | 8 | 20 |"));
    expect(codes(r.errors)).toEqual(["TESTING_SUM"]);
  });

  it("warns on overdue pending decision", () => {
    const r = parseProgressReport(example.replace("| Product Owner | 2026-11-30 | PENDING |", "| Product Owner | 2026-11-20 | PENDING |"));
    expect(r.errors).toEqual([]);
    expect(codes(r.warnings)).toContain("DECISION_OVERDUE");
  });

  it("warns on incomplete next action", () => {
    const r = parseProgressReport(example.replace("- [ ] ปิด Heatmap — Frontend Team — 2026-12-04", "- [ ] ปิด Heatmap — Frontend Team"));
    expect(r.errors).toEqual([]);
    expect(r.warnings.filter((w) => w.code === "NEXT_ACTION_INCOMPLETE").length).toBe(1);
  });

  it("accepts spaced hyphen separators and checked actions", () => {
    const r = parseProgressReport(example.replace("- [ ] ปิด Heatmap — Frontend Team — 2026-12-04", "- [x] ปิด Heatmap - Frontend Team - 2026-12-04"));
    expect(r.report!.summary.nextActions[1]).toMatchObject({ text: "ปิด Heatmap", owner: "Frontend Team", due: "2026-12-04", done: true });
  });

  it("collects multiple errors", () => {
    const bad = example.replace("status: WAITING_DECISION", "status: BOGUS").replace("| UAT | 5 | 0 |", "| UAT | 0 | 0 |");
    const r = parseProgressReport(bad);
    expect(codes(r.errors)).toEqual(expect.arrayContaining(["ENUM_INVALID", "WEIGHT_SUM"]));
    expect(r.report).toBeNull();
  });

  it("keeps unknown sections", () => {
    const r = parseProgressReport(example + "\n## Risks\n\n- อาจล่าช้า\n");
    expect(r.report!.extraSections).toEqual([{ heading: "Risks", markdown: "## Risks\n\n- อาจล่าช้า" }]);
  });
});
