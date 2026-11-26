import { describe, it, expect } from "vitest";
import fs from "node:fs";
import matter from "gray-matter";
import path from "node:path";
import { parseFrontMatter } from "@/lib/progress-format/frontmatter";

const example = fs.readFileSync(path.join(__dirname, "../../fixtures/example.md"), "utf8");
const withEdit = (from: RegExp | string, to: string) => example.replace(from, to);
const lineOf = (key: string) => example.split("\n").findIndex((l) => l.startsWith(key + ":")) + 1;

describe("parseFrontMatter", () => {
  it("parses CRLF+BOM identically", () => {
    const a = parseFrontMatter(example);
    const b = parseFrontMatter("\uFEFF" + example.replace(/\n/g, "\r\n"));
    expect(b).toEqual(a);
    expect(a.errors).toEqual([]);
  });

  it("reads example meta", () => {
    const { meta, bodyStartLine } = parseFrontMatter(example);
    expect(meta!.workId).toBe("HF-ATLAS-RAM");
    expect(meta!.status).toBe("WAITING_DECISION");
    expect(meta!.coOwners).toEqual(["HealthFlow Dev"]);
    expect(meta!.dueDate).toBe("2026-12-20");
    expect(meta!.reportDate).toBe("2026-11-26");
    expect(bodyStartLine).toBe(17);
  });

  it("defaults optional fields", () => {
    const { meta } = parseFrontMatter(example.replace(/^(project|co_owners|impact):.*\n/gm, ""));
    expect(meta!.coOwners).toEqual([]);
    expect(meta!.project).toBeNull();
    expect(meta!.impact).toBeNull();
  });

  it("no front matter -> FRONT_MATTER_MISSING", () => {
    const r = parseFrontMatter("# hi\n");
    expect(r.meta).toBeNull();
    expect(r.errors[0].code).toBe("FRONT_MATTER_MISSING");
    expect(r.errors[0].line).not.toBeNull();
  });

  it("unsupported format", () => {
    const r = parseFrontMatter(withEdit("bms-progress/1", "bms-progress/2"));
    expect(r.errors[0].code).toBe("FORMAT_UNSUPPORTED");
    expect(r.errors[0].line).toBe(lineOf("format"));
  });

  it("missing owner", () => {
    const r = parseFrontMatter(withEdit(/^owner:.*\n/m, ""));
    expect(r.errors[0].code).toBe("FIELD_REQUIRED");
    expect(r.errors[0].line).not.toBeNull();
  });

  it("invalid status", () => {
    const r = parseFrontMatter(withEdit(/^status:.*$/m, "status: DOING"));
    expect(r.errors[0].code).toBe("ENUM_INVALID");
    expect(r.errors[0].line).toBe(lineOf("status"));
  });

  it("invalid date", () => {
    const r = parseFrontMatter(withEdit(/^due_date:.*$/m, "due_date: 20/12/2026"));
    expect(r.errors[0].code).toBe("DATE_INVALID");
    expect(r.errors[0].line).toBe(lineOf("due_date"));
  });

  it("due before start", () => {
    const r = parseFrontMatter(withEdit(/^due_date:.*$/m, "due_date: 2026-10-01"));
    expect(r.errors[0].code).toBe("DATE_ORDER");
    expect(r.errors[0].line).toBe(lineOf("due_date"));
  });

  it("invalid work_id", () => {
    const r = parseFrontMatter(withEdit(/^work_id:.*$/m, "work_id: hf-atlas"));
    expect(r.errors[0].code).toBe("WORK_ID_INVALID");
    expect(r.errors[0].line).toBe(lineOf("work_id"));
  });

  it("collects all errors", () => {
    const r = parseFrontMatter(
      withEdit(/^status:.*$/m, "status: DOING").replace(/^risk:.*$/m, "risk: BIG"),
    );
    expect(r.errors.map((e) => e.code)).toEqual(["ENUM_INVALID", "ENUM_INVALID"]);
    expect(r.meta).toBeNull();
  });
});

describe("gray-matter cache", () => {
  it("does not retain parsed inputs", () => {
    const before = Object.keys((matter as unknown as { cache: object }).cache).length;
    for (let i = 0; i < 5; i++) parseFrontMatter(`---\nformat: bms-progress/1\nwork_id: HF-${i}-X\n---\nbody ${i}\n`);
    expect(Object.keys((matter as unknown as { cache: object }).cache).length).toBe(before);
  });
});
