import { describe, it, expect } from "vitest";
import { splitSections } from "@/lib/progress-format/markdown";
import { parseSummary, parseTesting, parseDecisions } from "@/lib/progress-format/sections";

const sec = (md: string, key: string) => splitSections(md, 1).sections.get(key)!;

describe("section parsers", () => {
  it("testing with zero executed gives null rates", () => {
    const r = parseTesting(sec("## Testing\n\n| Total | Passed | Failed | Pending |\n|---|---|---|---|\n| 5 | 0 | 0 | 5 |\n", "testing"));
    expect(r.errors).toEqual([]);
    expect(r.value).toMatchObject({ passRate: null, executedRate: 0 });
  });

  it("summary next action with only owner warns", () => {
    const r = parseSummary(sec("## Summary\n\n### Problem\na\n\n### Solution\nb\n\n### Result\nc\n\n### Next Action\n- [ ] do it — Bob\n", "summary"));
    expect(r.warnings.map((w) => w.code)).toEqual(["NEXT_ACTION_INCOMPLETE"]);
    expect(r.value.nextActions[0]).toMatchObject({ text: "do it", owner: "Bob", due: null });
  });

  it("decision overdue only when PENDING", () => {
    const md = "## Decisions\n\n| ID | Topic | Options | Owner | Due | Status |\n|---|---|---|---|---|---|\n| D1 | t | o | p | 2026-01-01 | DECIDED |\n";
    expect(parseDecisions(sec(md, "decisions"), "2026-02-01").warnings).toEqual([]);
  });
});

describe("regex safety", () => {
  it("summary subsection matching is linear on long lines", () => {
    for (const line of ["### " + " ".repeat(50000) + "x", "### " + " ".repeat(50000), "### " + "#".repeat(50000) + "x", "- [ ] " + " ".repeat(50000), "- " + " ".repeat(50000) + " x", "- [ ]" + " ".repeat(50000) + " ", "- " + " ".repeat(50000) + " x"]) {
      const md = `## Summary\n\n${line}\n\n### Problem\na\n\n### Next Action\n${line}\n`;
      const t0 = performance.now();
      parseSummary(sec(md, "summary"));
      expect(performance.now() - t0).toBeLessThan(200);
    }
  });
});
