import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent } from "mdast";
import type { Diagnostic, Section, TableRow } from "./types";

/** Strip BOM and convert CRLF/CR to LF. */
export function normalise(src: string): string {
  return src.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

const processor = unified().use(remarkParse).use(remarkGfm);

function shiftLines(node: any, offset: number): void {
  if (node.position) {
    node.position.start.line += offset;
    node.position.end.line += offset;
  }
  if (Array.isArray(node.children)) for (const c of node.children) shiftLines(c, offset);
}

/** Plain text of an mdast node (inline code, text, nested emphasis...). */
export function nodeText(node: any): string {
  if (typeof node.value === "string") return node.value;
  if (Array.isArray(node.children)) return node.children.map(nodeText).join("");
  return "";
}

export function normaliseTitle(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function splitSections(
  body: string,
  bodyStartLine: number,
): {
  sections: Map<string, Section>;
  preamble: RootContent[];
  duplicates: { title: string; heading: string; line: number; firstLine: number }[];
  /** Absolute line of the first `##` heading (AST based, so fenced code is ignored), or null. */
  firstSectionLine: number | null;
} {
  const text = normalise(body);
  const offset = bodyStartLine - 1;
  const tree = processor.parse(text) as Root;
  shiftLines(tree, offset);
  const lines = text.split("\n");

  const sections = new Map<string, Section>();
  const preamble: RootContent[] = [];
  let current: Section | null = null;
  const starts: Section[] = [];
  const duplicates: { title: string; heading: string; line: number; firstLine: number }[] = [];
  let firstSectionLine: number | null = null;

  for (const node of tree.children) {
    if (node.type === "heading" && node.depth === 2) {
      const heading = nodeText(node).trim().replace(/\s+/g, " ");
      const title = normaliseTitle(heading);
      current = { title, heading, line: node.position!.start.line, nodes: [], markdown: "" };
      firstSectionLine ??= current.line;
      // duplicate titles: first one wins, the repeat is reported to the caller
      const first = sections.get(title);
      if (!first) {
        sections.set(title, current);
        starts.push(current);
      } else {
        duplicates.push({ title, heading, line: current.line, firstLine: first.line });
      }
      continue;
    }
    if (current) current.nodes.push(node);
    else preamble.push(node);
  }

  const lastLine = offset + lines.length;
  starts.forEach((section, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].line - 1 : lastLine;
    section.markdown = lines.slice(section.line - 1 - offset, end - offset).join("\n").trimEnd();
  });

  return { sections, preamble, duplicates, firstSectionLine };
}

export function readTable(
  nodes: RootContent[],
  required: string[],
  sectionLine: number,
): { rows: TableRow[]; errors: Diagnostic[] } {
  const table = nodes.find((n) => n.type === "table");
  if (!table || table.type !== "table") {
    return {
      rows: [],
      errors: [
        {
          line: sectionLine,
          code: "TABLE_COLUMNS",
          message: `ไม่พบตารางในหัวข้อนี้ ต้องมีตารางที่มีคอลัมน์ ${required.join(", ")}`,
        },
      ],
    };
  }
  const [headerRow, ...bodyRows] = table.children;
  const headers = headerRow.children.map((c) => nodeText(c).trim().toLowerCase());
  const missing = required.filter((r) => !headers.includes(r.trim().toLowerCase()));
  if (missing.length) {
    return {
      rows: [],
      errors: [
        {
          line: headerRow.position?.start.line ?? sectionLine,
          code: "TABLE_COLUMNS",
          message: `ตารางขาดคอลัมน์ ${missing.join(", ")} ให้เพิ่มคอลัมน์ในแถวหัวตาราง`,
        },
      ],
    };
  }
  const rows: TableRow[] = bodyRows.map((r) => {
    const cells: Record<string, string> = {};
    headers.forEach((h, i) => {
      cells[h] = r.children[i] ? nodeText(r.children[i]).trim() : "";
    });
    return { line: r.position!.start.line, cells };
  });
  return { rows, errors: [] };
}
