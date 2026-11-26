// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DiagnosticsList } from "@/components/DiagnosticsList";
import { SubmitDropzone } from "@/components/SubmitDropzone";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const progress = { overall: 50, declared: 48, phases: [{ name: "Phase 1", computed: 50, declared: 50, selfAssessed: false }] };
const ok = { accepted: true, file: "a.md", work_id: "HF-A", week: "2026-W48", version: 1, reportId: 1, progress, errors: [], warnings: [{ line: 3, code: "W", message: "เตือนนะ" }] };
const bad = { accepted: false, file: "b.md", work_id: "HF-B", week: "2026-W48", version: null, reportId: null, progress: null, errors: [{ line: 7, code: "E", message: "พังแล้ว" }], warnings: [] };

describe("DiagnosticsList", () => {
  it("renders line number and message, and a dash for null line", () => {
    render(<DiagnosticsList kind="error" items={[{ line: 12, code: "X", message: "ข้อความ" }, { line: null, code: "Y", message: "ไม่มีบรรทัด" }]} />);
    expect(screen.getByText("บรรทัด 12")).toBeTruthy();
    expect(screen.getByText("ข้อความ")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
  });
});

describe("SubmitDropzone", () => {
  it("enables confirm for accepted files only after dry-run", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ results: [ok, bad] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SubmitDropzone />);
    const input = screen.getByTestId("file-input") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "a.md"), new File(["y"], "b.md")] } });
    const btn = (await screen.findByRole("button", { name: "ยืนยันส่ง (1 ไฟล์)" })) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(screen.getByText("บรรทัด 7")).toBeTruthy();
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toContain("dry_run=1");
  });

  it("rejects non-.md files client-side", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<SubmitDropzone />);
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.txt")] } });
    expect(await screen.findByText(/เฉพาะไฟล์ .md/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("warns when work_id differs from the hint", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ results: [ok] }), { status: 200 })));
    render(<SubmitDropzone workHint="HF-Z" />);
    expect(screen.getByText("กำลังส่งฉบับใหม่ของงาน HF-Z")).toBeTruthy();
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.md")] } });
    expect(await screen.findByText(/ไม่ตรงกับงาน HF-Z/)).toBeTruthy();
  });

  it("shows versions and links after confirm", async () => {
    const done = { ...ok, version: 3 };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [ok] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [done] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SubmitDropzone />);
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.md")] } });
    fireEvent.click(await screen.findByRole("button", { name: "ยืนยันส่ง (1 ไฟล์)" }));
    await waitFor(() => expect(screen.getByText(/ฉบับที่ 3/)).toBeTruthy());
    expect(screen.getByRole("link", { name: "เปิดหน้าโครงการ" }).getAttribute("href")).toBe("/works/HF-A");
  });

  async function confirmWith(finalResults: unknown[]) {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [ok, { ...ok, file: "c.md", work_id: "HF-C" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: finalResults }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SubmitDropzone />);
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.md"), new File(["x"], "c.md")] } });
    fireEvent.click(await screen.findByRole("button", { name: "ยืนยันส่ง (2 ไฟล์)" }));
  }

  it("final heading: all accepted", async () => {
    await confirmWith([ok, { ...ok, file: "c.md" }]);
    expect(await screen.findByText("ส่งรายงานเรียบร้อย")).toBeTruthy();
  });

  it("final heading: partial, with diagnostics of the failed file", async () => {
    await confirmWith([ok, { ...bad, file: "c.md" }]);
    expect(await screen.findByText("ส่งได้ 1 จาก 2 ไฟล์")).toBeTruthy();
    expect(screen.getByText("พังแล้ว")).toBeTruthy();
    expect(screen.queryByText("ส่งรายงานเรียบร้อย")).toBeNull();
  });

  it("final heading: none accepted", async () => {
    await confirmWith([{ ...bad, file: "a.md" }, { ...bad, file: "c.md" }]);
    expect(await screen.findByText("ส่งไม่สำเร็จ")).toBeTruthy();
  });

  it.each([
    [401, "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่"],
    [413, "ไฟล์ใหญ่เกินกำหนด"],
    [415, /ชนิดไฟล์ไม่รองรับ/],
  ])("maps HTTP %s to a Thai message", async (status, text) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "english" }), { status: status as number })));
    render(<SubmitDropzone />);
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.md")] } });
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText("english")).toBeNull();
  });

  it("maps a network failure to a Thai message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    render(<SubmitDropzone />);
    fireEvent.change(screen.getByTestId("file-input"), { target: { files: [new File(["x"], "a.md")] } });
    expect(await screen.findByText(/เชื่อมต่อเซิร์ฟเวอร์ไม่ได้/)).toBeTruthy();
  });
});
