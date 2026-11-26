import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { normalise, splitSections, readTable } from "@/lib/progress-format/markdown";
import { parseFrontMatter } from "@/lib/progress-format/frontmatter";

const example = fs.readFileSync(path.join(__dirname, "../../fixtures/example.md"), "utf8");

describe("markdown helpers", () => {
  it("normalises BOM and CRLF", () => {
    expect(normalise("\uFEFFa\r\nb\r\n")).toBe("a\nb\n");
  });

  it("normalises headings", () => {
    const { sections } = splitSections("##  Phases \nx\n## tasks\ny\n", 1);
    expect(sections.has("phases") && sections.has("tasks")).toBe(true);
    expect(sections.get("phases")!.heading).toBe("Phases");
  });

  it("section lines are file lines", () => {
    const fm = parseFrontMatter(example);
    const { sections } = splitSections(fm.body, fm.bodyStartLine);
    const fileLine = normalise(example).split("\n").findIndex((l) => l.trim() === "## Phases") + 1;
    expect(sections.get("phases")!.line).toBe(fileLine);
  });

  it("keeps preamble and subsections", () => {
    const { sections, preamble } = splitSections("intro\n## A\n### B\n- [ ] x\n", 1);
    expect(preamble.length).toBe(1);
    expect(sections.get("a")!.nodes.length).toBe(2);
  });

  it("readTable reads rows with file lines", () => {
    const body = "## Phases\n\n| Phase | Weight |\n|---|---|\n| A | 10 |\n| B | 90 |\n";
    const s = splitSections(body, 11).sections.get("phases")!;
    const { rows, errors } = readTable(s.nodes, ["phase", "weight"], s.line);
    expect(errors).toEqual([]);
    expect(rows.map((r) => r.cells.weight)).toEqual(["10", "90"]);
    expect(rows[0].line).toBe(15);
  });

  it("readTable missing Weight column -> TABLE_COLUMNS", () => {
    const s = splitSections("## Phases\n\n| Phase | Progress |\n|---|---|\n| A | 1 |\n", 1).sections.get("phases")!;
    const { errors } = readTable(s.nodes, ["Phase", "Weight"], s.line);
    expect(errors[0].code).toBe("TABLE_COLUMNS");
  });
});
