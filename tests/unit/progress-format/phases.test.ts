import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { splitSections } from "@/lib/progress-format/markdown";
import { parseFrontMatter } from "@/lib/progress-format/frontmatter";
import { computeProgress } from "@/lib/progress-format/phases";

const example = fs.readFileSync(path.join(__dirname, "../../fixtures/example.md"), "utf8");

function run(body: string) {
  const { sections } = splitSections(body, 1);
  return computeProgress(sections.get("phases")!, sections.get("tasks")!);
}

describe("computeProgress", () => {
  it("computes example progress", () => {
    const fm = parseFrontMatter(example);
    const { sections } = splitSections(fm.body, fm.bodyStartLine);
    const r = computeProgress(sections.get("phases")!, sections.get("tasks")!);
    expect(r.errors).toEqual([]);
    expect(r.overall).toBeCloseTo(49.907, 3);
    const dev = r.phases.find((p) => p.name === "Development")!;
    expect([dev.total, dev.done]).toEqual([27, 14]);
    const int = r.phases.find((p) => p.name === "Integration")!;
    expect([int.total, int.done]).toEqual([9, 4]);
    expect(r.declaredOverall).toBe(60);
  });

  it("warns on example mismatches", () => {
    const fm = parseFrontMatter(example);
    const { sections } = splitSections(fm.body, fm.bodyStartLine);
    const r = computeProgress(sections.get("phases")!, sections.get("tasks")!);
    expect(r.warnings.map((w) => w.code)).toEqual(["PROGRESS_MISMATCH", "PROGRESS_MISMATCH", "PROGRESS_MISMATCH"]);
    expect(r.warnings[0].message).toContain("Development");
    expect(r.warnings[1].message).toContain("Testing");
  });

  it("accepts percent weights", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 40% |\n| B | 60 % |\n\n## Tasks\n\n### A\n- [x] a\n### B\n- [ ] b\n");
    expect(r.errors).toEqual([]);
    expect(r.phases.map((p) => p.weight)).toEqual([40, 60]);
  });

  it("WEIGHT_SUM when total is 95", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 40 |\n| B | 55 |\n\n## Tasks\n\n### A\n- [x] a\n### B\n- [ ] b\n");
    expect(r.errors.map((e) => e.code)).toEqual(["WEIGHT_SUM"]);
  });

  it("WEIGHT_SUM on a bad weight cell, naming the row", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | abc |\n| B | 100 |\n\n## Tasks\n\n### B\n- [x] b\n");
    const e = r.errors.find((x) => x.code === "WEIGHT_SUM")!;
    expect(e.message).toContain("A");
    expect(e.line).toBe(5);
  });

  it("PHASE_DUPLICATE", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 50 |\n| a | 50 |\n\n## Tasks\n\n### A\n- [x] a\n");
    expect(r.errors.map((e) => e.code)).toContain("PHASE_DUPLICATE");
  });

  it("PHASE_UNKNOWN for a task heading not in the table", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 100 |\n\n## Tasks\n\n### A\n- [x] a\n### QA\n- [ ] q\n");
    expect(r.errors.map((e) => e.code)).toEqual(["PHASE_UNKNOWN"]);
  });

  it("matches phase names case-insensitively", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| My  Phase | 100 |\n\n## Tasks\n\n### my phase\n- [x] a\n");
    expect(r.errors).toEqual([]);
    expect(r.phases[0].total).toBe(1);
  });

  it("self-assessed phase", () => {
    const r = run("## Phases\n\n| Phase | Weight | Progress |\n|---|---|---|\n| A | 60 | 100 |\n| UAT | 40 | 40 |\n\n## Tasks\n\n### A\n- [x] a\n");
    const uat = r.phases[1];
    expect(uat.computed).toBe(40);
    expect(uat.selfAssessed).toBe(true);
    expect(r.warnings.map((w) => w.code)).toEqual(["PHASE_NO_TASKS"]);
  });

  it("task outside phase", () => {
    const r = run("## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 100 |\n\n## Tasks\n\n- [x] stray\n\n### A\n- [x] a\n");
    expect(r.tasksOutsidePhase).toBe(1);
    expect(r.warnings.map((w) => w.code)).toEqual(["TASK_OUTSIDE_PHASE"]);
  });
});
