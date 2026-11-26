import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
function run(...args: string[]) {
  const r = spawnSync("npx", ["tsx", "bin/bms-progress.ts", ...args], { cwd: root, shell: true, encoding: "utf8" });
  return { code: r.status, out: r.stdout ?? "" };
}

describe("cli", { timeout: 30000 }, () => {
  it("passes valid fixture", () => {
    const r = run("check", "tests/fixtures/example.md");
    expect(r.code).toBe(0);
    expect(r.out).toContain("49.9%");
  });
  it("fails on invalid status", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bmsp-"));
    const f = path.join(dir, "bad.md");
    writeFileSync(f, readFileSync(path.join(root, "tests/fixtures/example.md"), "utf8").replace("status: WAITING_DECISION", "status: DOING"));
    const r = run("check", f);
    expect(r.code).toBe(1);
    expect(r.out).toContain("ENUM_INVALID");
    expect(r.out).toContain("✘");
  });
  it("usage on bad args", () => {
    expect(run().code).toBe(2);
  });
  it("unreadable file", () => {
    expect(run("check", "nope.md").code).toBe(1);
  });
});
