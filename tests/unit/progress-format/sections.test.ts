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
    const lines = (n: number) => [
      "### " + " ".repeat(n) + "x",
      "### " + " ".repeat(n),
      "### " + "#".repeat(n) + "x",
      "- [ ] " + " ".repeat(n),
      "- " + " ".repeat(n) + " x",
      "- [ ]" + " ".repeat(n) + " ",
    ];
    // best of 3 to shed GC / scheduler noise
    const time = (line: string) => {
      const md = `## Summary

${line}

### Problem
a

### Next Action
${line}
`;
      const section = sec(md, "summary");
      let best = Infinity;
      for (let k = 0; k < 3; k++) {
        const t0 = performance.now();
        parseSummary(section);
        best = Math.min(best, performance.now() - t0);
      }
      return best;
    };
    const small = lines(5000);
    const big = lines(50000);
    // 10x input: linear ~10x, quadratic ~100x
    big.forEach((line, i) => {
      expect(time(line)).toBeLessThan(time(small[i]) * 40 + 50);
    });
  });
});
