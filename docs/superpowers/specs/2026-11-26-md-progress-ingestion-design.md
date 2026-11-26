# Design — รับรายงานความคืบหน้า (.md) เข้า BMS Executive Project Monitoring Dashboard

- วันที่: 2026-11-26
- สถานะ: อนุมัติแล้ว (2026-11-26)
- เอกสารที่เกี่ยวข้อง
  - TLS ของ Dashboard: `BMS Executive Project Monitoring Dashboard.txt` (ราก repo)
  - ต้นแบบหน้าจอ: `BMS Executive Dashboard.dc.html`
  - **รูปแบบไฟล์ที่นักพัฒนาส่ง: [`docs/PROGRESS-FORMAT.md`](../../PROGRESS-FORMAT.md)** — เป็นส่วนหนึ่งของ design นี้
  - ตัวอย่างไฟล์จริง: `docs/templates/EXAMPLE-HF-ATLAS-RAM.md`

---

## 1. เจตนาและเหตุผล

TLS ของ Executive Dashboard กำหนดหน้าจอให้ MD/CEO ไว้ครบ (ต้องเข้าใจสถานะองค์กรภายใน 3 นาที)
แต่ **ยังไม่มีแหล่งข้อมูล** — ต้นแบบเป็นข้อมูลสมมติ

ทีมพัฒนามีเอกสาร TLS รายโปรเจกต์อยู่แล้ว (เช่น Atlas HomeCare – Risk & Alert Map)
แต่แต่ละทีมเขียนต่างกัน และ **ตัวเลข % พิมพ์เอง ไม่ตรงกับเนื้อหา**
(TLS HomeCare: ประกาศ 62% แต่น้ำหนักรวมได้ 60% และนับ checkbox จริงได้ราว 50%)

ระบบนี้ทำให้:
1. ทุกโปรเจกต์ส่งรายงานเป็น `.md` รูปแบบเดียวกัน (BMS Progress Format v1)
2. ระบบ **คำนวณความคืบหน้าเองจาก checkbox** และดึงปัญหา/ความเสี่ยง/เรื่องที่ต้องตัดสินใจออกมาเป็นข้อมูล
3. ข้อมูลนั้นไปแสดงบน Executive Dashboard ตาม TLS เดิม

## 2. เป้าหมาย / ไม่ใช่เป้าหมาย / สิ่งที่ถือว่าล้มเหลว

**เป้าหมาย**
- นักพัฒนา/ผู้จัดการส่ง `.md` ได้ทางหน้าเว็บ (ลากวาง) และทาง API (`curl`/CI)
- รู้ผลตรวจไฟล์ทันที — ผิดตรงไหน บรรทัดไหน — ก่อนกดยืนยัน
- ผู้บริหารเห็น KPI, งานเสี่ยง/ต้องตัดสินใจ, สรุปรายฝ่าย, สรุปรายผู้จัดการ ตามรอบสัปดาห์
- เก็บทุกฉบับที่ส่ง ย้อนดูได้ว่าสัปดาห์ไหนรายงานอะไร

**ไม่ใช่เป้าหมาย (รุ่นแรก)**
- ดึงไฟล์จาก GitHub อัตโนมัติ (ทำภายหลังได้ ใช้ตัว parser เดียวกัน)
- AI Summary / AI Risk Detection / AI Quality Check (Phase 2 ตาม TLS ข้อ 20.2)
- คะแนนผู้จัดการ (Performance Score), Export PowerPoint, Push Notification
- แก้ไขรายงานบนหน้าเว็บ — แหล่งความจริงคือไฟล์ `.md` ของทีม

**ถือว่าล้มเหลวแม้จะทำงานได้**
- ตัวเลขบน Dashboard มาจาก % ที่พิมพ์เอง แทนที่จะคำนวณ (กลับไปเป็นปัญหาเดิม)
- รูปแบบไฟล์เข้มจนทีมเลิกส่ง หรือหลวมจนข้อมูลเชื่อไม่ได้
- ผู้บริหารต้องอ่านไฟล์ `.md` ดิบเพื่อเข้าใจสถานะ

## 3. ข้อจำกัด

- ข้อมูลในรายงานเป็นข้อมูลโครงการ **ไม่ใช่ข้อมูลผู้ป่วย** — ห้ามใส่ข้อมูลผู้ป่วยในไฟล์ (ระบุใน PROGRESS-FORMAT)
- ต้องใช้บน Desktop / iPad / Mobile ตาม TLS ข้อ 8–10
- deploy บนเซิร์ฟเวอร์ภายใน BMS ด้วย docker compose แบบเดียวกับ Atlas Platform
- ฟอนต์และภาษาไทยเป็นหลัก

## 4. ทางเลือกที่พิจารณา (Approaches)

**ตำแหน่งของระบบ** — ผู้ใช้เลือก **ก. เป็นแหล่งข้อมูลของ Executive Dashboard**
(ทางอื่นที่ไม่เลือก: เป็นโมดูลใน Atlas Platform — คนละหน้าที่กัน; ระบบแยกใหม่ — ซ้ำซ้อนกับ Executive Dashboard)

**วิธีส่งไฟล์**

| ทาง | ข้อดี | ข้อเสีย |
|---|---|---|
| **1. อัปโหลดผ่านเว็บ + API** ✅ เลือก | ทุกคนส่งได้ รวมถึงผู้จัดการที่ไม่ใช้ git, ตรวจไฟล์ทันที | ต้องกดส่งเองทุกสัปดาห์ |
| 2. ดึงจาก GitHub | นักพัฒนาแค่ commit, ได้ประวัติจาก git | ต้องตั้ง token, ทุก repo ต้องอยู่ GitHub, รู้ว่าผิดหลัง commit |
| 3. ทั้งสองทาง | ครบ | งานรุ่นแรกมากขึ้นมาก |

ผู้ใช้เลือก **ทาง 1** — TLS ของ Dashboard ให้ผู้จัดการเป็นผู้ส่งรายงาน และการตรวจทันทีคือสิ่งที่ทำให้ข้อมูลน่าเชื่อถือ

## 5. สิ่งที่ตัดสินใจแล้ว

### 5.1 รูปแบบไฟล์
ตาม [`docs/PROGRESS-FORMAT.md`](../../PROGRESS-FORMAT.md) — สรุปหลักการ:
- Front matter YAML สำหรับข้อมูลระบุตัวงาน, หัวข้อ `##` ชื่อตายตัว, ตาราง Markdown สำหรับข้อมูลเชิงโครงสร้าง
- 1 ไฟล์ = 1 งาน, `work_id` คงที่ตลอดอายุงาน
- % คำนวณจาก checkbox ใน `## Tasks` ถ่วงด้วย `Weight` ใน `## Phases`; % ที่พิมพ์ใช้เทียบและเตือนเท่านั้น
- แยก **error (ไม่รับไฟล์)** กับ **warning (รับพร้อมเตือน)** ตามรายการในข้อ 5 ของ PROGRESS-FORMAT

### 5.2 รอบรายงาน
- 1 การส่ง = รายงานของ **สัปดาห์ที่ `report_date` ตกอยู่**
- ส่งซ้ำในสัปดาห์เดียวกัน = ฉบับใหม่ (version+1) ระบบแสดงฉบับล่าสุด แต่เก็บทุกฉบับ
- "ยังไม่ส่งรายงาน" = งานที่ active และไม่มีรายงานในสัปดาห์ที่กำลังดู
- งานที่ส่ง `DONE` หรือ `CANCELLED` แล้ว ไม่ต้องส่งในสัปดาห์ถัดไป (ไม่นับว่าค้างส่ง)

- **การนับสัปดาห์ (ผู้ใช้อนุมัติ):** ISO 8601 (จันทร์–อาทิตย์) เขตเวลา `Asia/Bangkok`, `weekKey` เก็บแบบ `2026-W48`, แสดงผลเป็น "สัปดาห์ที่ 48 / 2569" พร้อมช่วงวันที่

### 5.2.0 ผู้จัดการของงาน (ผู้ใช้อนุมัติ)
- แต่ละงานมี **ผู้จัดการ 1 คน** = บัญชีผู้ใช้ (`Work.managerId → User`)
- ผู้ส่ง `work_id` ครั้งแรกเป็นผู้จัดการอัตโนมัติ, ADMIN เปลี่ยนได้
- ส่งรายงานงานได้ถ้าเป็นผู้จัดการของงาน หรือเป็น MANAGER ในฝ่ายเดียวกัน หรือ ADMIN
- `owner` ในไฟล์เป็นชื่อสำหรับแสดงเท่านั้น
- Filter/Manager Summary/Manager Detail ใช้ `managerId`
- "ยังไม่ส่งรายงาน" นับ 2 แบบ: **รายงาน** (งานที่ไม่มีฉบับของสัปดาห์) และ **รายผู้จัดการ** (ผู้จัดการที่มีงานค้างส่ง ≥ 1) — KPI การ์ดหลักใช้แบบรายผู้จัดการตาม TLS 7.2, Manager Summary คอลัมน์ "รายงานครบ" = ไม่มีงานค้างส่ง

### 5.2.1 มุมมองรายสัปดาห์ (Claude ตัดสินใจ)
- การดูสัปดาห์ W แสดง **ทุกงานที่ active** โดยใช้ **รายงานฉบับล่าสุดที่ `weekKey ≤ W`** (ยกข้อมูลเก่ามาแสดง) และติดป้าย "ยังไม่ส่งรายงาน" ถ้าไม่มีฉบับของสัปดาห์ W
- งานจะเริ่มแสดงตั้งแต่สัปดาห์ที่ส่งรายงานครั้งแรก
- งาน `DONE`/`CANCELLED` แสดงเฉพาะสัปดาห์ที่ปิดงาน (นับใน KPI "เสร็จแล้ว" สัปดาห์นั้น) สัปดาห์ถัดไปไม่แสดงในภาพรวม แต่ยังเปิดดูได้จาก Work Detail และการค้นหา
- ส่งย้อนหลังได้เฉพาะ **สัปดาห์ปัจจุบันและสัปดาห์ก่อนหน้า 1 สัปดาห์** เก่ากว่านั้นไม่รับ (กันตัวเลขย้อนหลังที่ผู้บริหารเคยเห็นเปลี่ยน)
- คำนวณตอนเรียกดู (query "latest ≤ W") ไม่เก็บ snapshot แยก

### 5.2.2 จัดสถานะเข้า KPI (Claude ตัดสินใจ)
| สถานะในไฟล์ | KPI / Donut |
|---|---|
| `NOT_STARTED` | ยังไม่ได้ทำ |
| `IN_PROGRESS`, `IN_REVIEW`, `WAITING_INFO` | กำลังดำเนินการ |
| `WAITING_DECISION` | รอตัดสินใจ |
| `DONE` | เสร็จแล้ว |
| `CANCELLED` | ไม่นับในทุก KPI และ chart |
| เลย `due_date` (ยกเว้น DONE/CANCELLED) | **ล่าช้า** — แทนที่ bucket เดิมใน Donut |

- KPI "เสี่ยงสูง" = Risk แสดง `HIGH` + `CRITICAL`
- KPI "ต้องตัดสินใจ" นับตามกติกา 5.3 (ซ้อนกับ bucket อื่นได้ จึงไม่ใช่ส่วนของ Donut ยกเว้น WAITING_DECISION)
- **สถานะรวมของฝ่าย** (ใช้กติกาแรกที่ตรง):
  1. **ต้องเร่งรัด** (แดง) — มีงาน CRITICAL หรือ ล่าช้า
  2. **ต้องติดตาม** (ส้ม) — มีงาน HIGH หรือ ต้องตัดสินใจ
  3. **เฝ้าระวัง** (เหลือง) — มีงาน MEDIUM หรือ มีงานยังไม่ส่งรายงาน
  4. **ปกติ** (เขียว)

### 5.3 การคำนวณสถานะที่แสดง
| ค่า | กติกา |
|---|---|
| Progress | ตาม PROGRESS-FORMAT ข้อ 3.2 ปัดทศนิยม 1 ตำแหน่ง |
| สถานะแสดง | `status` จากไฟล์ ยกเว้นเลย `due_date` และไม่ใช่ `DONE`/`CANCELLED` → **ล่าช้า** |
| Risk แสดง | max(`risk`, Impact สูงสุดของ Issue ที่ไม่ `RESOLVED`) |
| ต้องตัดสินใจ | มี Decision `PENDING` ≥ 1 หรือ `status = WAITING_DECISION` |
| สีสถานะ (TLS 11.1) | Critical=แดง, High=ส้ม, Medium=เหลือง, Low=เขียว, NOT_STARTED=เทา |

### 5.4 ผู้ใช้และสิทธิ์ (ตาม TLS ข้อ 4, 17)
| บทบาท | ทำอะไรได้ |
|---|---|
| `EXEC` (MD/CEO) | ดูทุกอย่าง |
| `MANAGER` | ดูทุกอย่าง, ส่งรายงานของงานในฝ่ายตัวเอง, ออก API token ของตัวเอง |
| `ADMIN` | จัดการผู้ใช้ ฝ่าย งาน (ปิด/เปิด active, ย้ายฝ่าย) |

- งานใหม่ถูกสร้างอัตโนมัติเมื่อส่ง `work_id` ครั้งแรก โดยผูกกับ `department` ในไฟล์ และผู้ส่งเป็นผู้จัดการ (5.2.0)
- ส่ง `work_id` ที่ไม่มีสิทธิ์ตาม 5.2.0 → ไม่รับ
- API token: ผูกกับผู้ใช้ เก็บเป็น hash, แสดงค่าจริงครั้งเดียวตอนสร้าง, เพิกถอนได้

### 5.4.1 ปรับหน้าจอตามภาพอ้างอิงของผู้ใช้ (2026-11-26, ledger R8)
ผู้ใช้ส่งภาพอ้างอิง 2 ภาพ — Claude ตัดสินใจตามข้อเสนอที่แจ้งผู้ใช้ไว้ (ผู้ใช้ยังไม่ได้ตอบยืนยัน):
- **หน้าภาพรวม (`/`)** ตามภาพ "HealthFlow Action Tracking": KPI 5 ใบ (ทั้งหมด/เสร็จ/On Track/At Risk/Blocked), ตารางตาม Workstream, Top Action Items, ประเด็นที่ต้องตัดสินใจ, กล่องข้อมูลธุรกิจ (รายได้, การใช้งาน, Home Visit) แสดง "ยังไม่เชื่อมต่อแหล่งข้อมูล"
- **หน้ารายฝ่าย (`/departments`)** เก็บมุมมองตาม TLS เดิม (KPI 8 ใบ, สรุปรายฝ่าย/ผู้จัดการ)
- **หน้าโครงการ (`/works/[workId]`)** ตามภาพ "Development Progress": วงแหวน %, Milestone, ฟีเจอร์, This/Next Week, Testing, Issues, Release Readiness, Timeline, Decision, Summary
- รูปแบบไฟล์เพิ่ม **ช่องที่ไม่บังคับ**: `workstream`, คอลัมน์ `Start`/`End` ใน Phases, สถานะท้ายหัวข้อโมดูล, `## This Week`, `## Next Week`, `## Release Readiness` (ดู PROGRESS-FORMAT)
- อัตราผ่านทดสอบหลัก = Passed ÷ Total; ปุ่ม "แก้ไข" ในภาพ → **ส่งฉบับใหม่** (ไฟล์ .md ยังเป็นแหล่งความจริง)
- สถานะ Health ของงาน: Blocked (มี Issue BLOCKED หรือ WAITING_INFO) → At Risk (HIGH/CRITICAL, ล่าช้า, รอตัดสินใจ) → Not Started → On Track; DONE / ยกเลิก แยก

### 5.5 หน้าจอรุ่นแรก (อิง TLS ข้อ 7, 14, 20.1)
1. **Executive Dashboard** — Header + filter (สัปดาห์/ฝ่าย/ผู้จัดการ/สถานะ), KPI 8 ใบ, Donut สถานะ, Bar รายฝ่าย, Risk summary, ตาราง Risk/Escalation/Decision, Department Summary, Manager Summary (ไม่มีคะแนน)
2. **Work Detail** — ข้อมูลงาน, กราฟ % รายสัปดาห์, phase computed vs declared, Summary, Issues, Decisions, Testing, คำเตือนของฉบับล่าสุด, เนื้อหา `.md` ที่ render, รายการทุกฉบับที่ส่ง
3. **Department Detail / Manager Detail** — รายการงานที่กรองแล้ว
4. **ส่งรายงาน** — ลากวางหลายไฟล์ → ผลตรวจรายไฟล์ (error/warning พร้อมเลขบรรทัด, % ที่คำนวณได้) → ยืนยัน
5. **สถานะการส่ง** — ตารางงาน × สัปดาห์ ส่งแล้ว/ยังไม่ส่ง
6. **Admin** — ผู้ใช้, ฝ่าย, งาน; **โปรไฟล์** — API token
7. **Export** — หน้า Dashboard พิมพ์เป็น PDF ได้ (print stylesheet)
- ออกแบบ responsive ตาม TLS ข้อ 8–10 (Card แทนตารางบน Mobile) อิงสีและ layout จาก `BMS Executive Dashboard.dc.html`

### 5.6 API
| Method | Path | หน้าที่ |
|---|---|---|
| `POST` | `/api/reports` (`?dry_run=1`) | รับ `.md` (body `text/markdown` หรือ multipart หลายไฟล์) ตรวจ+บันทึก |
| `GET` | `/api/reports/:id` | ฉบับที่ส่ง (parsed + raw) |
| `GET` | `/api/works`, `/api/works/:workId` | รายการงาน + รายงานล่าสุด / ประวัติ |
| `GET` | `/api/dashboard?week=&department=&manager=&status=` | ข้อมูลสรุปสำหรับหน้า Dashboard |
| CRUD | `/api/admin/*`, `/api/tokens` | ผู้ใช้ ฝ่าย งาน token |

Auth: session cookie (เว็บ) หรือ `Authorization: Bearer <token>` (API)
ผลตอบกลับของ `/api/reports` ตาม PROGRESS-FORMAT ข้อ 6.2 (`422` เมื่อมี error)

### 5.7 สถาปัตยกรรมและเทคโนโลยี (Claude เลือก — แก้ได้)
- **Next.js 14 (App Router) + Prisma + PostgreSQL 16 + NextAuth (credentials, bcrypt)** — โครงเดียวกับ Atlas Platform เพื่อใช้วิธี deploy เดิม
- **Parser** เป็นโมดูลแยก `src/lib/progress-format/` ไม่พึ่ง Next — ใช้ `gray-matter` (front matter), `unified` + `remark-parse` + `remark-gfm` (ตาราง/checkbox), `zod` (ตรวจ enum/รูปแบบ) คืนค่า `{ data, errors[], warnings[] }` พร้อมเลขบรรทัดจาก mdast position
  - ใช้โมดูลเดียวกันได้กับ CLI ตรวจไฟล์ในเครื่อง และการดึงจาก GitHub ในอนาคต
- Charts: Chart.js (ต้นแบบใช้อยู่แล้ว)
- Markdown render ในหน้า Work Detail: `react-markdown` + `remark-gfm` ปิด raw HTML (กัน XSS)
- Tests: Vitest — parser ทดสอบด้วยไฟล์ตัวอย่าง (`EXAMPLE-HF-ATLAS-RAM.md` ต้องคำนวณได้ 49.9%) และไฟล์ผิดรูปแบบทีละกรณี

### 5.8 ข้อมูล (Prisma — ร่าง)
```
Department(id, name unique, active)
User(id, username unique, passwordHash, displayName, role EXEC|MANAGER|ADMIN, departmentId?)
ApiToken(id, userId, label, tokenHash unique, lastUsedAt, revokedAt, createdAt)
Work(id, workId unique, title, departmentId, managerId → User, project, ownerName, active, createdAt)
Report(id, workId, weekKey "2026-W48", reportDate, version, isLatest,
       submittedById, submittedAt, rawMarkdown, formatVersion,
       status, displayStatus, risk, displayRisk, startDate, dueDate,
       progressComputed, progressDeclared, decisionPending Int, openIssues Int,
       testTotal?, testPassed?, testFailed?, testPending?,
       parsed Json   -- phases, tasks, summary, issues, decisions, changelog, extra sections
       warnings Json)
  @@unique([workId, weekKey, version])
```
- คอลัมน์ที่ Dashboard ต้อง filter/นับ แยกออกมาเป็นคอลัมน์; ที่เหลือเก็บใน `parsed`
- คำนวณ `displayStatus` (ล่าช้า) ณ เวลาแสดงผลด้วย ไม่ใช่แค่ตอนรับไฟล์ — เพราะวันเปลี่ยนแต่ไฟล์ไม่เปลี่ยน

### 5.9 สิ่งที่ต้องส่งมอบ
1. Dashboard ตามข้อ 5.5 พร้อม `docker-compose.yml` และ `docker-entrypoint.sh` (prisma migrate + seed ฝ่ายเริ่มต้น + admin คนแรกจาก `ADMIN_USERNAME`/`ADMIN_PASSWORD`)
2. `docs/PROGRESS-FORMAT.md` + `docs/templates/*`
3. CLI `npx bms-progress check <file.md>` — ตรวจไฟล์ในเครื่องโดยไม่ต้องส่ง (ใช้ parser เดียวกัน)

## 6. สิ่งที่ปล่อยให้ผู้พัฒนาตัดสินใจ
- โครงสร้างโฟลเดอร์/คอมโพเนนต์, รายละเอียด UI ที่ไม่ได้กำหนดในต้นแบบ
- ข้อความ error/warning (ภาษาไทย, ต้องบอกบรรทัดและวิธีแก้)
- รายละเอียด migration และ index
