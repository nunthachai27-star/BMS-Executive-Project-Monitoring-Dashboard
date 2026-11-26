# MD Progress Ingestion + Executive Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the BMS Executive Project Monitoring Dashboard as a Next.js app whose data comes from `.md` progress reports (BMS Progress Format v1) uploaded via web or API, with progress computed from checkboxes.

**Architecture:** A pure TypeScript parser (`src/lib/progress-format/`) turns Markdown into a typed report plus line-numbered errors/warnings; it has no Next/DB imports so the CLI and a future GitHub sync reuse it. An ingestion service applies DB rules (permissions, departments, versioning, back-date limit) and stores every version. A week-view query layer computes "latest report ≤ week W" per active work and derives KPIs, charts, department/manager summaries on read. Next.js App Router pages render it; auth is NextAuth credentials (bcrypt) plus bearer API tokens.

**Tech Stack:** Next.js 14.2 (App Router), React 18.3, TypeScript 5.5, Prisma 5.22 + PostgreSQL 16, next-auth 5 beta (credentials), bcryptjs, gray-matter, unified + remark-parse + remark-gfm, zod, react-markdown, chart.js 4.4 + react-chartjs-2, Vitest, tsx. Node 20 in Docker.

**Spec:** `docs/superpowers/specs/2026-11-26-md-progress-ingestion-design.md` and `docs/PROGRESS-FORMAT.md` (the format is normative — every rule there is a requirement here).

## Global Constraints

- Repo root: `D:\Project\BMS Executive Project Monitoring Dashboard`, branch `feat/md-progress-ingestion`. Keep `BMS Executive Dashboard.dc.html` as the visual reference (colours, layout, Sarabun font); do not delete it.
- Copy the Atlas Platform deployment pattern from `D:\Project\Healthfkow\Atlas-Platform-Implementation` (`Dockerfile`, `docker-entrypoint.sh`, `src/auth.ts` + `src/auth.config.ts` edge split, `scripts/bootstrap-admin.ts`). No Google provider.
- Format id is exactly `bms-progress/1`. Enums exactly as PROGRESS-FORMAT §2–3 (`NOT_STARTED IN_PROGRESS IN_REVIEW WAITING_INFO WAITING_DECISION DONE CANCELLED`; `LOW MEDIUM HIGH CRITICAL`; issue `OPEN BLOCKED RESOLVED`; decision `PENDING DECIDED`).
- `work_id` regex `^[A-Z0-9-]{3,40}$`. Dates `YYYY-MM-DD` (Gregorian).
- Weeks: ISO 8601, Monday–Sunday, timezone `Asia/Bangkok`; key `YYYY-Www` (e.g. `2026-W48`); display `สัปดาห์ที่ 48 / 2569` (Buddhist year = ISO year + 543).
- Progress rounding: store/display 1 decimal; compare unrounded values for warnings. Mismatch threshold: **> 10 points**.
- Back-dating: accept `report_date` in the current week or the previous one only.
- UI copy in Thai. Markdown rendering must not render raw HTML.
- No patient data in reports (state it in the upload page help text).
- Every DB-touching test runs against a disposable Postgres (`docker-compose.test.yml`, host port 5434), never the dev DB.

## Review Focus

1. **Windows files** — CRLF line endings and a UTF-8 BOM must parse identically to LF, with the same line numbers. → Task 2 test `parses CRLF+BOM identically`.
2. **Template as-is** — `docs/templates/PROGRESS-TEMPLATE.md` (empty Issues/Decisions tables, zero tests) must be accepted with no errors. → Task 4 test `accepts the blank template`.
3. **Heading/number variants** — `## tasks`, `##  Phases ` and `Weight` cells like `40%` must be accepted. → Task 2 test `normalises headings`, Task 3 test `accepts percent weights`.
4. **Double submit** — two simultaneous uploads of the same work/week must yield versions 1 and 2 with exactly one `isLatest`. → Task 7 test `concurrent submits get distinct versions`.
5. **Week boundary** — at `2026-11-29T17:30:00Z` (Mon 00:30 Bangkok) the current week is `2026-W49`, so a `report_date` of `2026-11-16` (W47) is rejected as too old. → Task 5 test `current week uses Bangkok time`, Task 7 test `rejects report older than previous week`.

---

## File Structure

```
package.json, tsconfig.json, next.config.mjs, vitest.config.ts
Dockerfile, docker-entrypoint.sh, docker-compose.yml, docker-compose.test.yml, .env.example
prisma/schema.prisma, prisma/seed.ts                 # seed = departments
scripts/bootstrap-admin.ts, scripts/user.ts
bin/bms-progress.ts                                   # CLI
src/lib/progress-format/
  types.ts        # all parser types + enums
  markdown.ts     # BOM/CRLF normalise, mdast build, section split, table→rows helper
  frontmatter.ts  # front matter → Meta + diagnostics
  phases.ts       # Phases table + Tasks checkboxes → PhaseResult[] + progress
  sections.ts     # Summary, Issues, Decisions, Testing, Change Log
  index.ts        # parseProgressReport()
src/lib/week.ts         # ISO week helpers (Bangkok)
src/lib/rules.ts        # displayStatus, displayRisk, decisionRequired, kpiBucket, departmentStatus
src/lib/prisma.ts
src/lib/session.ts      # requireUser(req) → web session or bearer token
src/lib/tokens.ts       # create/verify/revoke API tokens
src/server/ingest.ts    # submitReport()
src/server/weekView.ts  # getWeekView(), getWorkDetail()
src/auth.ts, src/auth.config.ts, src/middleware.ts
src/app/(app)/page.tsx                 # Executive Dashboard
src/app/(app)/submit/page.tsx          # ส่งรายงาน
src/app/(app)/works/[workId]/page.tsx  # Work Detail
src/app/(app)/departments/[id]/page.tsx, managers/[id]/page.tsx
src/app/(app)/submissions/page.tsx     # สถานะการส่ง
src/app/(app)/admin/page.tsx, profile/page.tsx
src/app/login/page.tsx
src/app/api/reports/route.ts, reports/[id]/route.ts
src/app/api/works/route.ts, works/[workId]/route.ts
src/app/api/dashboard/route.ts
src/app/api/tokens/route.ts, tokens/[id]/route.ts
src/app/api/admin/{users,departments,works}/route.ts
src/components/*        # KpiCards, StatusDonut, DeptBar, RiskTable, DeptSummary, ManagerSummary, WeekPicker, Filters, StatusBadge, ProgressTrend, DiagnosticsList
tests/unit/**, tests/integration/**, tests/fixtures/*.md
```

---

### Task 1: Project scaffold, schema, test harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `vitest.config.ts`, `prisma/schema.prisma`, `src/lib/prisma.ts`, `docker-compose.test.yml`, `tests/integration/setup.ts`, `tests/unit/smoke.test.ts`, `.env.example`, `.gitignore`
- Test: `tests/unit/smoke.test.ts`

**Interfaces:**
- Produces: Prisma models below; `prisma` client singleton from `src/lib/prisma.ts`; npm scripts `test` (unit), `test:int` (integration, needs test DB), `db:test:up`.

Prisma schema (exact names — later tasks use them):
```prisma
enum Role { EXEC MANAGER ADMIN }
model Department { id Int @id @default(autoincrement()); name String @unique; active Boolean @default(true); users User[]; works Work[] }
model User { id Int @id @default(autoincrement()); username String @unique; passwordHash String; displayName String; role Role; departmentId Int?; department Department? @relation(fields:[departmentId], references:[id]); active Boolean @default(true); lastLoginAt DateTime?; tokens ApiToken[]; managedWorks Work[] @relation("WorkManager"); reports Report[] }
model ApiToken { id Int @id @default(autoincrement()); userId Int; user User @relation(fields:[userId], references:[id]); label String; tokenHash String @unique; lastUsedAt DateTime?; revokedAt DateTime?; createdAt DateTime @default(now()) }
model Work { id Int @id @default(autoincrement()); workId String @unique; title String; departmentId Int; department Department @relation(fields:[departmentId], references:[id]); managerId Int; manager User @relation("WorkManager", fields:[managerId], references:[id]); project String?; ownerName String; active Boolean @default(true); createdAt DateTime @default(now()); reports Report[] }
model Report {
  id Int @id @default(autoincrement()); workRef Int; work Work @relation(fields:[workRef], references:[id])
  weekKey String; reportDate DateTime @db.Date; version Int; isLatest Boolean
  submittedById Int; submittedBy User @relation(fields:[submittedById], references:[id]); submittedAt DateTime @default(now())
  rawMarkdown String; formatVersion String
  status String; risk String; startDate DateTime @db.Date; dueDate DateTime @db.Date
  progressComputed Float; progressDeclared Float?
  decisionPending Int; openIssues Int; maxOpenIssueImpact String?
  testTotal Int?; testPassed Int?; testFailed Int?; testPending Int?
  parsed Json; warnings Json
  @@unique([workRef, weekKey, version]); @@index([weekKey]); @@index([workRef, isLatest])
}
```
(Write it in normal multi-line Prisma style; semicolons above are only for compactness.)

- [ ] **Step 1:** `npm init` equivalent: write `package.json` with the Tech Stack deps (versions: next `^14.2.35`, react/react-dom `18.3.1`, prisma/@prisma/client `^5.22.0`, next-auth `^5.0.0-beta.31`, bcryptjs `^3.0.3`, typescript `5.5.3`, vitest `^2.1.8`, tsx `^4.22.4`, gray-matter `^4.0.3`, unified `^11.0.5`, remark-parse `^11.0.0`, remark-gfm `^4.0.0`, zod `^3.23.8`, react-markdown `^9.0.1`, chart.js `4.4.1`, react-chartjs-2 `^5.2.0`). Scripts: `dev`, `build`, `start`, `test` = `vitest run tests/unit`, `test:int` = `vitest run tests/integration`, `db:test:up` = `docker compose -f docker-compose.test.yml up -d`, `user`, `bootstrap:admin`, `progress` = `tsx bin/bms-progress.ts`. Run `npm install`.
- [ ] **Step 2:** Write `prisma/schema.prisma` (above) and run `npx prisma validate`. Expected: `The schema ... is valid`.
- [ ] **Step 3:** `docker-compose.test.yml`: one `postgres:16` service, db/user/pass `bmsprog_test`, `127.0.0.1:5434:5432`, tmpfs data. `tests/integration/setup.ts` (vitest `globalSetup` for the integration project): sets `DATABASE_URL=postgresql://bmsprog_test:bmsprog_test@127.0.0.1:5434/bmsprog_test` and runs `prisma db push --force-reset --skip-generate`. Export a helper `resetDb()` that truncates all tables `RESTART IDENTITY CASCADE`.
- [ ] **Step 4:** Smoke test `tests/unit/smoke.test.ts`: `expect(1 + 1).toBe(2)`; run `npm test` → PASS. Run `npm run db:test:up && npx vitest run tests/integration --passWithNoTests` → exits 0.
- [ ] **Step 5:** Commit `chore: scaffold Next.js + Prisma + Vitest`.

---

### Task 2: Parser foundation — normalise, sections, tables, front matter

**Files:**
- Create: `src/lib/progress-format/types.ts`, `markdown.ts`, `frontmatter.ts`
- Test: `tests/unit/progress-format/markdown.test.ts`, `frontmatter.test.ts`; fixtures `tests/fixtures/example.md` (copy of `docs/templates/EXAMPLE-HF-ATLAS-RAM.md`), `tests/fixtures/template.md` (copy of PROGRESS-TEMPLATE)

**Interfaces:**
- Produces (in `types.ts`):
```ts
export const WORK_STATUSES = ['NOT_STARTED','IN_PROGRESS','IN_REVIEW','WAITING_INFO','WAITING_DECISION','DONE','CANCELLED'] as const
export type WorkStatus = typeof WORK_STATUSES[number]
export const SEVERITIES = ['LOW','MEDIUM','HIGH','CRITICAL'] as const
export type Severity = typeof SEVERITIES[number]
export interface Diagnostic { line: number | null; code: DiagnosticCode; message: string }   // message in Thai, says how to fix
export interface Meta { format: string; workId: string; title: string; department: string; project: string | null; owner: string; coOwners: string[]; reportDate: string; startDate: string; dueDate: string; status: WorkStatus; risk: Severity; impact: string | null }
export interface Section { title: string /* normalised lower-case */; heading: string /* original */; line: number; nodes: RootContent[]; markdown: string }
export interface TableRow { line: number; cells: Record<string, string> }  // keys = header text lower-cased, trimmed
```
`DiagnosticCode` union = error codes `FRONT_MATTER_MISSING FORMAT_UNSUPPORTED FIELD_REQUIRED ENUM_INVALID DATE_INVALID DATE_ORDER WORK_ID_INVALID SECTION_REQUIRED SUMMARY_EMPTY WEIGHT_SUM PHASE_DUPLICATE PHASE_UNKNOWN ID_DUPLICATE TESTING_SUM TABLE_COLUMNS DEPARTMENT_UNKNOWN FORBIDDEN REPORT_TOO_OLD` and warning codes `PROGRESS_MISMATCH PHASE_NO_TASKS TASK_OUTSIDE_PHASE NEXT_ACTION_INCOMPLETE DECISION_OVERDUE PROGRESS_UNCHANGED REPORT_DATE_FUTURE REPORT_DATE_PREVIOUS_WEEK`.
- `markdown.ts`: `normalise(src: string): string` (strip BOM, CRLF→LF); `splitSections(body: string, bodyStartLine: number): { sections: Map<string, Section>; preamble: RootContent[] }` (split on depth-2 headings; key = heading text trimmed, internal whitespace collapsed, lower-cased; line numbers are **file** lines, i.e. offset by front-matter length); `readTable(nodes: RootContent[], required: string[], sectionLine: number): { rows: TableRow[]; errors: Diagnostic[] }` (first GFM table in nodes; missing required column → `TABLE_COLUMNS`).
- `frontmatter.ts`: `parseFrontMatter(src: string): { meta: Meta | null; body: string; bodyStartLine: number; errors: Diagnostic[] }` using gray-matter; validate with zod. Keep gray-matter from coercing dates: parse YAML with `JSON_SCHEMA`-like behaviour or stringify Date objects back to `YYYY-MM-DD` before validating.

- [ ] **Step 1: Failing tests**
  - `parses CRLF+BOM identically`: `parseFrontMatter('\uFEFF' + example.replace(/\n/g,'\r\n'))` deep-equals the result for `example`.
  - `normalises headings`: body `"##  Phases \n...\n## tasks\n"` → `sections.has('phases') && sections.has('tasks')`.
  - `section lines are file lines`: in `example.md`, `sections.get('phases').line` equals the 1-based line of `## Phases` in the file.
  - `reads example meta`: `meta.workId === 'HF-ATLAS-RAM'`, `meta.status === 'WAITING_DECISION'`, `meta.coOwners` equals `['HealthFlow Dev']`, `meta.dueDate === '2026-12-20'`.
  - Error cases (one test each, assert `errors[0].code`): no front matter → `FRONT_MATTER_MISSING`; `format: bms-progress/2` → `FORMAT_UNSUPPORTED`; missing `owner` → `FIELD_REQUIRED`; `status: DOING` → `ENUM_INVALID`; `due_date: 20/12/2026` → `DATE_INVALID`; `due_date` before `start_date` → `DATE_ORDER`; `work_id: hf-atlas` → `WORK_ID_INVALID`. Each error has a non-null `line` pointing at that key's line.
  - `readTable` with a missing `Weight` column → `TABLE_COLUMNS`.
- [ ] **Step 2:** `npm test -- progress-format` → FAIL (modules missing).
- [ ] **Step 3:** Implement `types.ts`, `markdown.ts`, `frontmatter.ts` per Interfaces. Find a key's line by scanning the raw front-matter lines for `^key:`.
- [ ] **Step 4:** `npm test -- progress-format` → PASS.
- [ ] **Step 5:** Commit `feat(parser): front matter, sections, tables`.

---

### Task 3: Phases, Tasks and progress computation

**Files:**
- Create: `src/lib/progress-format/phases.ts`
- Test: `tests/unit/progress-format/phases.test.ts`

**Interfaces:**
- Consumes: `Section`, `readTable`, `Diagnostic` (Task 2).
- Produces:
```ts
export interface PhaseResult { name: string; weight: number; declared: number | null; total: number; done: number; computed: number /* unrounded 0–100 */; selfAssessed: boolean /* true when no tasks and declared used */; modules: { name: string | null; total: number; done: number }[]; line: number }
export interface ProgressResult { phases: PhaseResult[]; overall: number; declaredOverall: number | null; tasksOutsidePhase: number; errors: Diagnostic[]; warnings: Diagnostic[] }
export function computeProgress(phasesSection: Section, tasksSection: Section): ProgressResult
```
Rules: Weight cell = integer with optional `%`; weights must sum to 100 (`WEIGHT_SUM`); duplicate phase names (case-insensitive) → `PHASE_DUPLICATE`; a `### X` under Tasks with no matching phase → `PHASE_UNKNOWN`. Checkboxes = GFM list items with `checked !== null` at any depth under a `###`; `####` names the module. Phase with no tasks: `computed = declared ?? 0`, `selfAssessed = true`, warning `PHASE_NO_TASKS`. `overall = Σ weight × computed / 100`. `declaredOverall = Σ weight × declared / 100` only if every phase has `declared`, else null. `PROGRESS_MISMATCH` warning per phase where `|declared − computed| > 10` (skip selfAssessed), and once for overall when `|declaredOverall − overall| > 10`. Checkboxes before the first `###` → `TASK_OUTSIDE_PHASE` (one warning, count in `tasksOutsidePhase`).

- [ ] **Step 1: Failing tests**
  - `computes example progress`: on `example.md` → `overall` toBeCloseTo `49.907`, 3; Development `{ total: 27, done: 14 }`; Integration `{ total: 9, done: 4 }`; `declaredOverall === 60`.
  - `warns on example mismatches`: warning codes equal `['PROGRESS_MISMATCH','PROGRESS_MISMATCH','PROGRESS_MISMATCH']` for Development, Testing and overall (in that order).
  - `accepts percent weights`: weights `40%` etc. → no `WEIGHT_SUM`.
  - `WEIGHT_SUM` when weights total 95; `PHASE_DUPLICATE`; `PHASE_UNKNOWN` for `### QA` not in table.
  - `self-assessed phase`: phase `UAT` with no tasks and Progress 40 → `computed 40`, `selfAssessed true`, warning `PHASE_NO_TASKS`.
  - `task outside phase`: a checkbox directly under `## Tasks` → `tasksOutsidePhase 1`, warning `TASK_OUTSIDE_PHASE`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `computeProgress`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(parser): phase weights and checkbox progress`.

---

### Task 4: Summary, Issues, Decisions, Testing, Change Log + `parseProgressReport`

**Files:**
- Create: `src/lib/progress-format/sections.ts`, `src/lib/progress-format/index.ts`
- Test: `tests/unit/progress-format/sections.test.ts`, `parse.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
```ts
export interface NextAction { text: string; owner: string | null; due: string | null; done: boolean; line: number }
export interface Summary { problem: string; solution: string; result: string; nextActions: NextAction[] }
export interface Issue { id: string; issue: string; impact: Severity; owner: string; status: 'OPEN'|'BLOCKED'|'RESOLVED'; due: string | null; line: number }
export interface Decision { id: string; topic: string; options: string; owner: string; due: string | null; status: 'PENDING'|'DECIDED'; line: number }
export interface Testing { total: number; passed: number; failed: number; pending: number; passRate: number | null /* passed/(passed+failed)*100 */; executedRate: number | null /* (passed+failed)/total*100 */; notes: string[] }
export interface ParsedReport { meta: Meta; progress: ProgressResult; summary: Summary; issues: Issue[]; decisions: Decision[]; testing: Testing | null; changeLog: { date: string; version: string; change: string }[]; extraSections: { heading: string; markdown: string }[]; preambleMarkdown: string }
export interface ParseResult { report: ParsedReport | null /* null iff errors.length > 0 */; errors: Diagnostic[]; warnings: Diagnostic[] }
export function parseProgressReport(markdown: string): ParseResult
```
Rules: required sections `phases`, `tasks`, `summary` → `SECTION_REQUIRED`. Summary subsections `### Problem|Solution|Result|Next Action` (case-insensitive); empty problem/solution/result → `SUMMARY_EMPTY`. Next Action line format `text — owner — YYYY-MM-DD` (split on ` — ` em dash; also accept ` - ` hyphen with spaces); missing owner or date → `NEXT_ACTION_INCOMPLETE`. Issue/Decision enums → `ENUM_INVALID`; duplicate IDs → `ID_DUPLICATE`. Testing: `passed+failed+pending ≠ total` → `TESTING_SUM`; rates null when divisor 0; bullets after the table → `notes`. Decision `PENDING` with `due < meta.reportDate` → `DECISION_OVERDUE`. Any section not in the known list → `extraSections` (original markdown). Collect all errors (don't stop at first).

- [ ] **Step 1: Failing tests**
  - `parses example end-to-end`: `errors` empty; `warnings.length === 3`; `issues.length === 3`, `issues[0]` = `{ id:'ISS-001', impact:'HIGH', status:'BLOCKED', due:'2026-11-30' }` (subset); `decisions[0].status === 'PENDING'`; `testing` = `{ total:80, passed:42, failed:8, pending:30, passRate:84, executedRate:62.5 }` (subset); `summary.nextActions.length === 5`, first = `{ owner:'Product Owner', due:'2026-11-30', done:false }` (subset); `testing.notes.length === 3`.
  - `accepts the blank template`: `parseProgressReport(template).errors` is `[]`, `issues` `[]`, `testing.passRate === null`.
  - One test each: missing `## Summary` → `SECTION_REQUIRED`; empty `### Problem` → `SUMMARY_EMPTY`; issue impact `URGENT` → `ENUM_INVALID`; two `ISS-001` → `ID_DUPLICATE`; Testing 80/42/8/20 → `TESTING_SUM`; pending decision due `2026-11-20` with report_date `2026-11-26` → warning `DECISION_OVERDUE`; next action without date → warning `NEXT_ACTION_INCOMPLETE`.
  - `collects multiple errors`: file with bad status and weights 95 → both `ENUM_INVALID` and `WEIGHT_SUM`.
  - `keeps unknown sections`: `## Risks` appears in `extraSections`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test` → all PASS.
- [ ] **Step 5:** Commit `feat(parser): summary, issues, decisions, testing`.

---

### Task 5: Week helpers, display rules, CLI

**Files:**
- Create: `src/lib/week.ts`, `src/lib/rules.ts`, `bin/bms-progress.ts`
- Test: `tests/unit/week.test.ts`, `tests/unit/rules.test.ts`, `tests/unit/cli.test.ts`

**Interfaces:**
- Produces:
```ts
// week.ts
export function weekKeyOf(date: string /* YYYY-MM-DD */): string
export function currentWeekKey(now: Date): string          // Asia/Bangkok
export function previousWeekKey(key: string): string
export function weekRange(key: string): { start: string; end: string }  // Monday..Sunday
export function formatWeekThai(key: string): string        // "สัปดาห์ที่ 48 / 2569"
export function todayBangkok(now: Date): string            // YYYY-MM-DD
// rules.ts
export type DisplayStatus = WorkStatus | 'LATE'
export type KpiBucket = 'NOT_STARTED' | 'IN_PROGRESS' | 'WAITING_DECISION' | 'DONE' | 'LATE' | 'EXCLUDED'
export type DeptStatus = 'URGENT' | 'FOLLOW_UP' | 'WATCH' | 'NORMAL'   // ต้องเร่งรัด / ต้องติดตาม / เฝ้าระวัง / ปกติ
export function displayStatus(status: WorkStatus, dueDate: string, today: string): DisplayStatus
export function displayRisk(risk: Severity, maxOpenIssueImpact: Severity | null): Severity
export function decisionRequired(status: WorkStatus, decisionPending: number): boolean
export function kpiBucket(s: DisplayStatus): KpiBucket
export function departmentStatus(works: { risk: Severity; status: DisplayStatus; decisionRequired: boolean; submittedThisWeek: boolean }[]): DeptStatus
export const STATUS_LABEL_TH: Record<DisplayStatus, string>; export const DEPT_STATUS_LABEL_TH: Record<DeptStatus, string>; export const RISK_COLOR: Record<Severity, string>
```
Values from spec §5.2.2/5.3: `LATE` when `today > dueDate` and status not `DONE`/`CANCELLED`. Buckets: `IN_REVIEW`,`WAITING_INFO`,`IN_PROGRESS`→`IN_PROGRESS`; `CANCELLED`→`EXCLUDED`. Dept status first match: any `CRITICAL` or `LATE` → URGENT; any `HIGH` or decisionRequired → FOLLOW_UP; any `MEDIUM` or not submitted → WATCH; else NORMAL. Colours: CRITICAL red, HIGH orange, MEDIUM yellow, LOW green, NOT_STARTED grey (take hex values from `BMS Executive Dashboard.dc.html`).
- CLI: `npm run progress -- check <file...>` prints per file `✔ <file> — 49.9%` or `✘ <file>` then `  L<line> <code> <message>` for each error/warning; exit code 1 if any file has errors.

- [ ] **Step 1: Failing tests**
  - week: `weekKeyOf('2026-11-26') === '2026-W48'`; `weekKeyOf('2026-01-01') === '2026-W01'`; `weekKeyOf('2027-01-01') === '2026-W53'`; `weekRange('2026-W48')` = `{ start:'2026-11-23', end:'2026-11-29' }`; `formatWeekThai('2026-W48') === 'สัปดาห์ที่ 48 / 2569'`; `previousWeekKey('2027-W01') === '2026-W53'`; **`current week uses Bangkok time`**: `currentWeekKey(new Date('2026-11-29T17:30:00Z')) === '2026-W49'` and `currentWeekKey(new Date('2026-11-29T16:30:00Z')) === '2026-W48'`.
  - rules: `displayStatus('IN_PROGRESS','2026-12-20','2026-12-21') === 'LATE'`; same with `'DONE'` → `'DONE'`; on due date itself → not LATE; `displayRisk('MEDIUM','HIGH') === 'HIGH'`, `displayRisk('CRITICAL','LOW') === 'CRITICAL'`; `kpiBucket('WAITING_INFO') === 'IN_PROGRESS'`, `kpiBucket('CANCELLED') === 'EXCLUDED'`; departmentStatus: one LATE LOW work → `URGENT`; one HIGH → `FOLLOW_UP`; one LOW with decisionRequired → `FOLLOW_UP`; one LOW not submitted → `WATCH`; all LOW submitted → `NORMAL`.
  - cli: spawn `tsx bin/bms-progress.ts check tests/fixtures/example.md` → exit 0, stdout contains `49.9%`; on a fixture with `status: DOING` → exit 1, stdout contains `ENUM_INVALID`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (`Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' })` for today; ISO week arithmetic on UTC dates).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: week helpers, display rules, check CLI`.

---

### Task 6: Auth — users, sessions, API tokens

**Files:**
- Create: `src/auth.config.ts`, `src/auth.ts`, `src/middleware.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/lib/tokens.ts`, `src/lib/session.ts`, `scripts/bootstrap-admin.ts`, `scripts/user.ts`, `prisma/seed.ts`, `src/app/login/page.tsx`, `src/app/api/tokens/route.ts`, `src/app/api/tokens/[id]/route.ts`
- Test: `tests/integration/tokens.test.ts`, `tests/integration/session.test.ts`

**Interfaces:**
- Produces:
```ts
// tokens.ts
export async function createToken(userId: number, label: string): Promise<{ id: number; token: string /* "bmsp_" + 32 random bytes base64url, shown once */ }>
export async function verifyToken(token: string): Promise<{ id: number; role: Role; departmentId: number | null } | null>  // sha256 lookup, rejects revoked/inactive, updates lastUsedAt
export async function revokeToken(userId: number, tokenId: number): Promise<boolean>
// session.ts
export type AuthUser = { id: number; username: string; role: Role; departmentId: number | null }
export async function requireUser(req: Request): Promise<AuthUser>   // Bearer token first, else NextAuth session; throws HttpError(401)
export class HttpError extends Error { constructor(public status: number, message: string) }
export function requireRole(user: AuthUser, ...roles: Role[]): void   // throws HttpError(403)
```
- Session JWT carries `id`, `role`, `departmentId` (add in `jwt`/`session` callbacks in `auth.config.ts`).
- Middleware: redirect unauthenticated pages to `/login`; `/api/*` (except `/api/auth/*`) passes through so bearer tokens reach route handlers (handlers call `requireUser`). Exclude `_next/static`, `_next/image`, `favicon.ico`, `icon.svg`.
- `prisma/seed.ts`: upsert departments `Health Flow`, `BMS Development`, `Smart Innovation`, `Infra / Support`, `งานอื่น ๆ`. `bootstrap-admin.ts`: as Atlas — create ADMIN from `ADMIN_USERNAME`/`ADMIN_PASSWORD` only when User table empty. `scripts/user.ts`: `add <username> <role> [department]` (prompts password), `passwd`, `disable`.
- Token API: `GET /api/tokens` (own tokens, no hashes), `POST /api/tokens {label}` → `{ id, token }`, `DELETE /api/tokens/:id`.

- [ ] **Step 1: Failing tests**
  - `createToken` returns a token starting `bmsp_`; DB stores only `tokenHash` (≠ token); `verifyToken(token)` returns the user; after `revokeToken` → `null`; inactive user → `null`; random string → `null`.
  - `requireUser` with header `Authorization: Bearer <valid>` → AuthUser; with bad token → throws `HttpError` status 401; `requireRole(manager,'ADMIN')` throws 403.
- [ ] **Step 2:** `npm run test:int` → FAIL.
- [ ] **Step 3:** Implement; login page = username/password form in Thai (Sarabun), errors "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง".
- [ ] **Step 4:** `npm run test:int` → PASS. Manually: `npm run dev`, bootstrap admin, log in at `/login` → redirected to `/`.
- [ ] **Step 5:** Commit `feat: credentials auth, roles, API tokens`.

---

### Task 7: Ingestion service + `POST /api/reports`

**Files:**
- Create: `src/server/ingest.ts`, `src/app/api/reports/route.ts`, `src/app/api/reports/[id]/route.ts`
- Test: `tests/integration/ingest.test.ts`, `tests/integration/reports-route.test.ts`

**Interfaces:**
- Consumes: `parseProgressReport` (Task 4), week + rules (Task 5), `AuthUser`/`requireUser` (Task 6).
- Produces:
```ts
export interface SubmitResult { accepted: boolean; file?: string; work_id: string | null; week: string | null; version: number | null; reportId: number | null;
  progress: { overall: number; declared: number | null; phases: { name: string; computed: number; declared: number | null; selfAssessed: boolean }[] } | null;
  errors: Diagnostic[]; warnings: Diagnostic[] }
export async function submitReport(markdown: string, user: AuthUser, opts: { dryRun: boolean; now: Date; fileName?: string }): Promise<SubmitResult>
```
Rules, in order: parse → if parse errors return them. Department by exact name (case-insensitive) must exist & be active → `DEPARTMENT_UNKNOWN`. Week = `weekKeyOf(reportDate)`; if before `previousWeekKey(currentWeekKey(now))` → `REPORT_TOO_OLD`; if `reportDate > todayBangkok(now)` → warning `REPORT_DATE_FUTURE`; if week is previous week → warning `REPORT_DATE_PREVIOUS_WEEK`. Permission (spec 5.2.0): existing work → allowed if user is its manager, a MANAGER whose `departmentId` = work's department, or ADMIN; new work → allowed if ADMIN or MANAGER whose department = file department; EXEC never → `FORBIDDEN`. Previous latest report (any earlier week) with same rounded progress → warning `PROGRESS_UNCHANGED`. If `dryRun` → return without writing. Otherwise in one `prisma.$transaction` (Serializable, retry up to 3× on P2002/serialization failure): upsert Work (create with `managerId = user.id`; on existing, update title/project/ownerName, keep department and manager), next version = max(version for work+week)+1, set previous `isLatest=false` for that work+week, insert Report with denormalised columns (`decisionPending` = PENDING count, `openIssues` = non-RESOLVED count, `maxOpenIssueImpact`, test counts), `parsed` = ParsedReport JSON, `warnings`. Progress numbers in the result rounded to 1 decimal.
- Route: `POST /api/reports` accepts `text/markdown` (one file) → `SubmitResult` with status 200, or 422 when `!accepted`; `multipart/form-data` field `files` (many) → `{ results: SubmitResult[] }` status 200 (each file independent). `?dry_run=1` → dryRun. Max 1 MB per file → 413. `GET /api/reports/:id` → report row + parsed (auth required).

- [ ] **Step 1: Failing tests** (seed: departments, users `mgr-hf` MANAGER Health Flow, `mgr-dev` MANAGER BMS Development, `exec` EXEC, `admin`; `now = 2026-11-27T03:00:00Z`)
  - `accepts example as new work`: `mgr-hf` submits example → `accepted`, `week '2026-W48'`, `version 1`, `progress.overall 49.9`; Work row has `managerId = mgr-hf.id`.
  - `dry run writes nothing`: count of Report rows unchanged.
  - `resubmit same week bumps version`: second submit → `version 2`; exactly one `isLatest` row for that work/week.
  - **`concurrent submits get distinct versions`**: `Promise.all` of two submits → versions `{1,2}`, one `isLatest`.
  - `PROGRESS_UNCHANGED`: report for W47 (`report_date 2026-11-19`) then W48 with same checkboxes → warning present.
  - **`rejects report older than previous week`**: `now = 2026-11-29T17:30:00Z`, `report_date 2026-11-16` → `REPORT_TOO_OLD`; `report_date 2026-11-23` → accepted with `REPORT_DATE_PREVIOUS_WEEK`.
  - `FORBIDDEN`: `mgr-dev` submitting Health Flow work → `FORBIDDEN`; `exec` submitting → `FORBIDDEN`; `admin` → accepted.
  - `DEPARTMENT_UNKNOWN`: `department: Marketing`.
  - Route: `text/markdown` with bad file → HTTP 422 and `accepted:false`; multipart with one good + one bad → 200, `results[0].accepted` true, `results[1].accepted` false; no auth → 401; 1.5 MB body → 413.
- [ ] **Step 2:** `npm run test:int` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run test:int` → PASS.
- [ ] **Step 5:** Commit `feat: report ingestion with versioning and permissions`.

---

### Task 8: Week view query layer + read APIs

**Files:**
- Create: `src/server/weekView.ts`, `src/app/api/dashboard/route.ts`, `src/app/api/works/route.ts`, `src/app/api/works/[workId]/route.ts`
- Test: `tests/integration/weekView.test.ts`

**Interfaces:**
- Consumes: rules + week (Task 5), Report/Work models.
- Produces:
```ts
export interface WeekFilters { department?: number; manager?: number; status?: KpiBucket }
export interface WorkRow { workId: string; title: string; department: { id: number; name: string }; manager: { id: number; name: string }; ownerName: string;
  reportId: number; reportWeek: string; submittedThisWeek: boolean; status: DisplayStatus; bucket: KpiBucket; risk: Severity; decisionRequired: boolean;
  progress: number; dueDate: string; impact: string | null; nextAction: string | null /* first not-done next action text */; problem: string }
export interface WeekView { week: string; label: string; range: { start: string; end: string }; lastUpdated: string | null;
  kpi: { total: number; inProgress: number; done: number; notStarted: number; late: number; highRisk: number; decisionRequired: number; managersNotSubmitted: number; worksNotSubmitted: number };
  donut: Record<Exclude<KpiBucket,'EXCLUDED'>, number>; byDepartment: { id: number; name: string; total: number; inProgress: number; notStarted: number; highRisk: number; late: number; done: number; status: DeptStatus }[];
  riskCounts: Record<Severity, number>; attention: WorkRow[] /* not started, HIGH/CRITICAL, late, or decision required; sorted CRITICAL→LOW then dueDate */;
  managers: { id: number; name: string; department: string; total: number; risky: number; notStarted: number; reportedAll: boolean }[]; works: WorkRow[] }
export async function getWeekView(week: string, filters: WeekFilters, now: Date): Promise<WeekView>
export async function getWorkDetail(workId: string): Promise<{ work: WorkRow; history: { week: string; version: number; progress: number; submittedAt: string; submittedBy: string; reportId: number }[]; latest: ParsedReport; warnings: Diagnostic[] } | null>
export async function getSubmissionGrid(weeks: string[]): Promise<{ workId: string; title: string; manager: string; cells: Record<string, 'SUBMITTED' | 'MISSING' | 'CLOSED' | 'NOT_YET'> }[]>
```
Rules (spec 5.2.1): for each active Work, pick report with max `(weekKey, version)` where `weekKey ≤ week` and `isLatest`; skip works with none (not started reporting yet). Skip works whose picked report is DONE/CANCELLED **and** `reportWeek < week`. `submittedThisWeek = reportWeek === week`. `today` for LATE = `min(todayBangkok(now), weekRange(week).end)` so past weeks show lateness as of that week. `kpi.total` excludes `EXCLUDED`. `managersNotSubmitted` = distinct managers with ≥1 row `!submittedThisWeek` (DONE/CANCELLED rows in their closing week count as submitted). Filters apply before aggregation. `/api/dashboard?week=2026-W48&department=&manager=&status=` → WeekView (default week = current). `/api/works` → current week's `works`; `/api/works/:workId` → `getWorkDetail`.

- [ ] **Step 1: Failing tests** (fixtures built via `submitReport` from Task 7 with small inline markdown builders in `tests/integration/helpers.ts`: `buildReport({ workId, department, status, risk, reportDate, dueDate, done, total, decisions?, issues? })`)
  - `carries forward last report`: work A reported W47 only → W48 view includes A with `submittedThisWeek false`, and `kpi.worksNotSubmitted 1`, `managersNotSubmitted 1`.
  - `closed work shown only in closing week`: B DONE in W47 → in W47 `kpi.done 1`; in W48 not in `works`.
  - `cancelled excluded`: C CANCELLED in W48 → not counted in `kpi.total` or donut.
  - `late in past week view`: D IN_PROGRESS due `2026-11-25`, reported W48 → W48 view (now in W49) `status 'LATE'`, `donut.LATE 1`; W47 view (report from W47, due not passed by `2026-11-22`) → not LATE.
  - `risk from open issue`: E risk LOW with open CRITICAL issue → `risk 'CRITICAL'`, in `attention`, department status `URGENT`.
  - `decision required`: F with PENDING decision → `kpi.decisionRequired 1`, dept `FOLLOW_UP`.
  - `filters`: `department` filter returns only that department's works and KPIs recomputed.
  - `latest version wins`: two versions in W48 with progress 40 then 60 → row progress 60.
  - `getSubmissionGrid`: A for [W47,W48] → `{ '2026-W47':'SUBMITTED', '2026-W48':'MISSING' }`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (one query for candidate reports with `weekKey <= week`, reduce in TS — data volume is small: tens of works).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: week view aggregation and read APIs`.

---

### Task 9: App shell + Executive Dashboard page

**Files:**
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, components `WeekPicker`, `Filters`, `KpiCards`, `StatusDonut`, `DeptBar`, `RiskSummary`, `RiskTable`, `DeptSummary`, `ManagerSummary`, `StatusBadge`
- Test: `tests/unit/components/dashboard.test.tsx` (Vitest + @testing-library/react + jsdom — add as devDeps)

**Interfaces:**
- Consumes: `getWeekView` (server component calls it directly), labels/colours from `rules.ts`.
- Page reads `searchParams` `week`, `department`, `manager`, `status`; filters update the URL (no client state store).
- Layout per TLS 7.1–7.6 and the `.dc.html` mockup: header (system name, `formatWeekThai`, date range in Thai, last updated, filters, Export button = `window.print()`), 8 KPI cards, donut + department bar + risk summary, attention table (งาน/ฝ่าย/ผู้รับผิดชอบ/สถานะ/Risk/ผลกระทบ/สิ่งที่ต้องทำ — rows link to Work Detail), department summary, manager summary (ไม่มีคะแนน). Nav: Dashboard, ส่งรายงาน, สถานะการส่ง, Admin (ADMIN only), โปรไฟล์, ออกจากระบบ.
- Responsive: ≥1200 px desktop grid; 768–1199 iPad 2-column cards; <768 mobile — KPI 2-col grid, tables become cards (TLS 9.4/9.5). Print stylesheet hides nav/filters.
- Empty state (no reports at all): message "ยังไม่มีรายงาน — ส่งไฟล์ .md ได้ที่เมนู ส่งรายงาน" with link.

- [ ] **Step 1: Failing tests** (render components with a fixed `WeekView` fixture): `KpiCards` shows `9` under `งานทั้งหมด`; `RiskTable` renders one row per `attention` item with Thai status label `ล่าช้า` for LATE; `DeptSummary` shows `ต้องเร่งรัด` for URGENT; empty `WeekView` → empty-state text.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. Manual: `npm run dev`, submit `example.md` via curl (Task 7), open `/` at 1440 px, 1024 px, 390 px widths — layout matches the three breakpoints; print preview hides nav.
- [ ] **Step 5:** Commit `feat: executive dashboard page`.

---

### Task 10: Submit page (ส่งรายงาน)

**Files:**
- Create: `src/app/(app)/submit/page.tsx`, `src/components/SubmitDropzone.tsx`, `src/components/DiagnosticsList.tsx`
- Test: `tests/unit/components/submit.test.tsx`

**Interfaces:**
- Consumes: `POST /api/reports` multipart (Task 7) — first with `?dry_run=1`, then for real on confirm.
- Behaviour: drop/select multiple `.md` → dry-run → per-file card: file name, `work_id`, week label, overall % (computed vs declared), phases table, errors (red, `บรรทัด N`), warnings (amber). Button **ยืนยันส่ง** enabled when ≥1 file has no errors; sends only those; shows version numbers returned. Help panel: link to PROGRESS-FORMAT (render `docs/PROGRESS-FORMAT.md` at `/format`), download template, "ห้ามใส่ข้อมูลผู้ป่วย".
- Add route `src/app/(app)/format/page.tsx` rendering `docs/PROGRESS-FORMAT.md` with react-markdown (no raw HTML) and `/templates/*` served from `public/templates/` (copy the two template files there at build — add a `prebuild` script).

- [ ] **Step 1: Failing tests**: `DiagnosticsList` renders `บรรทัด 12` and the message for a diagnostic `{line:12,...}` and `—` for `line:null`; `SubmitDropzone` with mocked fetch returning one accepted + one rejected result → confirm button enabled and labelled `ยืนยันส่ง (1 ไฟล์)`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. Manual: drop `example.md` + a broken copy; confirm; dashboard shows the work.
- [ ] **Step 5:** Commit `feat: report upload page with dry-run preview`.

---

### Task 11: Work Detail, Department/Manager Detail, Submission status

**Files:**
- Create: `src/app/(app)/works/[workId]/page.tsx`, `src/app/(app)/departments/[id]/page.tsx`, `src/app/(app)/managers/[id]/page.tsx`, `src/app/(app)/submissions/page.tsx`, `src/components/ProgressTrend.tsx`, `src/components/WorkList.tsx`
- Test: `tests/unit/components/detail.test.tsx`

**Interfaces:**
- Consumes: `getWorkDetail`, `getWeekView` (with department/manager filter), `getSubmissionGrid` (last 8 weeks ending at current).
- Work Detail (TLS 14.2): header (title, work_id, department, manager, owner, dates, status badge, risk), progress trend line (one point per week, latest version), phase table computed vs declared with "ประเมินเอง" tag, Summary 4 blocks, Next Actions, Issues, Decisions, Testing (pass rate / executed), warnings of latest version, rendered extra sections + preamble, version history table (week, version, %, submitted by/at; link `?report=<id>` shows that version).
- Department/Manager Detail: `WorkList` of that slice + the KPI cards.
- Submissions: grid works × weeks with ✔ / ✘ / ปิดแล้ว / — ; filter by department.

- [ ] **Step 1: Failing tests**: phase table marks a `selfAssessed` phase with `ประเมินเอง`; `ProgressTrend` receives points sorted by week ascending; submissions grid renders `✘` for `MISSING`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. Manual: open `/works/HF-ATLAS-RAM`, check numbers match the CLI output (49.9%, 3 warnings).
- [ ] **Step 5:** Commit `feat: work, department, manager detail and submission grid`.

---

### Task 12: Admin and Profile

**Files:**
- Create: `src/app/(app)/admin/page.tsx`, `src/app/(app)/profile/page.tsx`, `src/app/api/admin/users/route.ts`, `src/app/api/admin/departments/route.ts`, `src/app/api/admin/works/route.ts`
- Test: `tests/integration/admin.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `requireRole(user,'ADMIN')`, token API (Task 6).
- Admin API: users `GET`/`POST {username,displayName,role,departmentId,password}`/`PATCH {id, role?, departmentId?, active?, password?}`; departments `GET`/`POST {name}`/`PATCH {id,name?,active?}`; works `GET`/`PATCH {workId, managerId?, departmentId?, active?}`. Passwords bcrypt (cost 12), min length 8.
- Profile: change own password (requires current password), list/create/revoke API tokens; new token shown once with copy button and the curl snippet from PROGRESS-FORMAT §6.2.

- [ ] **Step 1: Failing tests**: MANAGER calling admin routes → 403; ADMIN reassigning a work's manager → `Work.managerId` updated and the new manager can submit for it (call `submitReport`); deactivating a department makes `submitReport` return `DEPARTMENT_UNKNOWN`; password < 8 chars → 400.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: admin management and profile tokens`.

---

### Task 13: Docker deploy + README

**Files:**
- Create: `Dockerfile`, `docker-entrypoint.sh`, `docker-compose.yml`, `README.md`
- Modify: `.env.example`

**Interfaces:**
- Compose: `db` postgres:16 (`127.0.0.1:5435:5432`, volume `bmsprog-db`, healthcheck, `restart: unless-stopped`), `app` (port `${APP_PORT:-3100}:3000`, env `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `AUTH_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `restart: unless-stopped`). Entrypoint: wait for db → `prisma db push --skip-generate` → `tsx prisma/seed.ts` → `tsx scripts/bootstrap-admin.ts` → `next start`.
- README (Thai): run locally, run tests, deploy, create users, link to PROGRESS-FORMAT.

- [ ] **Step 1:** `docker compose up --build -d` → `curl -s -o /dev/null -w "%{http_code}" http://localhost:3100/login` prints `200`.
- [ ] **Step 2:** Copy the example to a temp file with `report_date` set to today (otherwise it may be `REPORT_TOO_OLD`). Log in with bootstrap admin, create a MANAGER for Health Flow and a token, then `curl -X POST "http://localhost:3100/api/reports" -H "Authorization: Bearer $T" -H "Content-Type: text/markdown; charset=utf-8" --data-binary @docs/templates/EXAMPLE-HF-ATLAS-RAM.md` → JSON with `"accepted":true` and `"overall":49.9`. Dashboard shows 1 work, Health Flow `ต้องติดตาม`.
- [ ] **Step 3:** `docker compose down && docker compose up -d` → data persists.
- [ ] **Step 4:** `npm test && npm run test:int && npm run build` all pass.
- [ ] **Step 5:** Commit `chore: docker deploy and README`.
