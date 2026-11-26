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

  describe("format extensions", () => {
    it("parses optional fields from example", () => {
      const r = parseProgressReport(example);
      expect(r.errors).toEqual([]);
      expect(r.warnings.length).toBe(3);
      const rep = r.report!;
      expect(rep.progress.overall).toBeCloseTo(49.907, 2);
      expect(rep.meta.workstream).toBe("Product Development");
      const dev = rep.progress.phases.find((p) => p.name === "Development")!;
      expect(dev.start).toBe("2026-11-08");
      expect(dev.end).toBe("2026-12-04");
      const f02 = dev.modules.find((m) => m.name === "F02 Alert Engine")!;
      expect(f02).toMatchObject({ status: "AT_RISK", statusExplicit: true });
      expect(dev.modules.find((m) => m.name === "API")).toMatchObject({ status: "IN_PROGRESS", statusExplicit: false });
      expect(rep.thisWeek.length).toBe(5);
      expect(rep.thisWeek.filter((i) => i.done).length).toBe(2);
      expect(rep.nextWeek.length).toBe(4);
      expect(rep.releaseReadiness!.percent).toBeCloseTo(25);
      expect(rep.releaseReadiness!.items.length).toBe(12);
      expect(rep.testing!.passRateOfTotal).toBe(52.5);
    });

    it("defaults when fields are absent", () => {
      const rep = parseProgressReport(template).report!;
      expect(rep.meta.workstream).toBeNull();
      expect(rep.thisWeek).toEqual([]);
      expect(rep.nextWeek).toEqual([]);
      expect(rep.releaseReadiness).toBeNull();
      expect(rep.progress.phases[0].start).toBeNull();
      expect(rep.progress.phases[0].end).toBeNull();
    });

    const mod = (md: string, name: string) =>
      parseProgressReport(md).report!.progress.phases.find((p) => p.name === "Development")!.modules.find((x) => x.name === name);

    it("keeps non-status tail in the name without diagnostics", () => {
      const md = example.replace("#### API", "#### F05 SLA — API");
      const r = parseProgressReport(md);
      expect(r.errors).toEqual([]);
      expect(r.warnings.length).toBe(3);
      expect(mod(md, "F05 SLA — API")).toMatchObject({ statusExplicit: false, status: "IN_PROGRESS" });
    });

    it("warns on near-miss module status", () => {
      for (const tail of ["AT RISK", "ON_HOLD", "at-risk"]) {
        const md = example.replace("#### API", `#### X — ${tail}`);
        const r = parseProgressReport(md);
        expect(r.errors).toEqual([]);
        const w = r.warnings.filter((x) => x.code === "MODULE_STATUS_UNKNOWN");
        expect(w.length).toBe(1);
        expect(w[0].line).toBeGreaterThan(1);
        expect(mod(md, `X — ${tail}`)).toMatchObject({ statusExplicit: false });
      }
    });

    it("accepts lower-case underscore status", () => {
      const md = example.replace("#### API", "#### X — at_risk");
      expect(mod(md, "X")).toMatchObject({ status: "AT_RISK", statusExplicit: true });
      expect(parseProgressReport(md).warnings.length).toBe(3);
    });

    it("allows End without Start", () => {
      const md = example.replace("| 2026-11-08 | 2026-12-04 |", "|  | 2026-12-04 |");
      const r = parseProgressReport(md);
      expect(r.errors).toEqual([]);
      const dev = r.report!.progress.phases.find((p) => p.name === "Development")!;
      expect(dev.start).toBeNull();
      expect(dev.end).toBe("2026-12-04");
    });

    it("keeps lower-case tail in the name", () => {
      const r = parseProgressReport(example.replace("#### API", "#### F10 Pre — post\n- [ ] x"));
      expect(r.errors).toEqual([]);
      const m = r.report!.progress.phases.find((p) => p.name === "Development")!.modules.find((x) => x.name === "F10 Pre — post")!;
      expect(m.statusExplicit).toBe(false);
      expect(m.status).toBe("IN_PROGRESS");
    });

    it("accepts lower-case known status", () => {
      const r = parseProgressReport(example.replace("#### API", "#### F10 Pre — blocked"));
      const m = r.report!.progress.phases.find((p) => p.name === "Development")!.modules.find((x) => x.name === "F10 Pre")!;
      expect(m).toMatchObject({ status: "BLOCKED", statusExplicit: true });
    });

    it("flags End before Start and bad dates", () => {
      const r = parseProgressReport(example.replace("| 2026-11-08 | 2026-12-04 |", "| 2026-12-08 | 2026-12-04 |"));
      expect(codes(r.errors)).toContain("DATE_ORDER");
      const r2 = parseProgressReport(example.replace("| 2026-11-08 | 2026-12-04 |", "| 2026-13-08 | 2026-12-04 |"));
      expect(codes(r2.errors)).toContain("DATE_INVALID");
    });
  });

  describe("duplicate sections and preamble", () => {
    it("errors on a repeated known section with both line numbers", () => {
      const lines = example.split("\n");
      const first = lines.findIndex((l) => l === "## Tasks") + 1;
      const r = parseProgressReport(`${example}\n## Tasks\n\n- [ ] extra\n`);
      const d = r.errors.find((e) => e.code === "SECTION_DUPLICATE");
      expect(d).toBeTruthy();
      expect(d!.message).toContain(`บรรทัด ${first}`);
      expect(d!.message).toContain(`บรรทัด ${d!.line}`);
      expect(r.report).toBeNull();
    });
    it("warns (not errors) on a repeated unknown section", () => {
      const r = parseProgressReport(`${example}\n## Notes\n\na\n\n## Notes\n\nb\n`);
      expect(r.errors).toEqual([]);
      expect(r.warnings.filter((w) => w.code === "SECTION_DUPLICATE")).toHaveLength(1);
    });
    it("cuts the preamble at the first real heading, not a ## inside a code fence", () => {
      const fence = "```";
      const md = example.replace("# Atlas HomeCare", `${fence}\n## not a heading\n${fence}\n\n# Atlas HomeCare`);
      const r = parseProgressReport(md);
      expect(r.errors).toEqual([]);
      expect(r.report!.preambleMarkdown).toContain("## not a heading");
      expect(r.report!.preambleMarkdown).toContain("ติดตามผู้ป่วย HomeCare");
      expect(r.report!.preambleMarkdown).not.toContain("## Phases");
    });
  });
});
