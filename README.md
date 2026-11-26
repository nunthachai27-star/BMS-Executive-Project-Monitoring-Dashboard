# BMS Executive Project Monitoring Dashboard

ระบบรับรายงานความคืบหน้าโครงการจากหัวหน้าฝ่ายในรูปแบบไฟล์ Markdown (`bms-progress/1`) แล้วสรุปเป็นแดชบอร์ดสำหรับผู้บริหาร
(ภาพรวมรายสัปดาห์ รายฝ่าย รายงาน/Work รายตัว และสถานะการส่งรายงาน)

เทคโนโลยี: Next.js 14, Prisma 5.22, PostgreSQL 16, next-auth 5 (beta)

รูปแบบไฟล์รายงาน: [docs/PROGRESS-FORMAT.md](docs/PROGRESS-FORMAT.md)
(ตัวอย่างและ template อยู่ใน `docs/templates/`)

## รันบนเครื่อง (dev)

```bash
cp .env.example .env              # แก้ AUTH_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD
npm ci
docker compose up -d db           # Postgres ที่ 127.0.0.1:5435
npx prisma db push                # สร้าง/อัปเดต schema (ไม่มีโฟลเดอร์ migrations)
npx tsx prisma/seed.ts            # seed รายชื่อฝ่าย
npm run bootstrap:admin           # สร้าง ADMIN คนแรก (เมื่อยังไม่มีผู้ใช้)
npm run dev                       # http://localhost:3000
```

## รันทดสอบ

```bash
npm test                          # unit tests
npm run db:test:up                # DB ทดสอบ (Postgres พอร์ต 5434, ข้อมูลอยู่ใน tmpfs)
npm run test:int                  # integration tests
npm run build                     # ตรวจ build (prebuild จะ copy docs/templates/*.md ไป public/templates/)
```

## Deploy ด้วย docker compose

```bash
cp .env.example .env
# ตั้งค่าใน .env:
#   AUTH_SECRET     (จำเป็น: openssl rand -base64 32 — ถ้าว่าง container จะไม่ start)
#   AUTH_URL        URL ที่ผู้ใช้เปิดจริง เช่น https://progress.example.com
#   APP_PORT        พอร์ตของแอปบนเครื่อง host (ค่าเริ่มต้น 3100)
#   ADMIN_USERNAME / ADMIN_PASSWORD  ใช้สร้าง ADMIN คนแรกเมื่อตารางผู้ใช้ยังว่าง (รหัสผ่านอย่างน้อย 8 ตัว)
docker compose up --build -d
```

ลำดับตอน start ของ container `app`: รอ DB, `prisma db push --skip-generate`, seed ฝ่าย, สร้าง admin คนแรก, `next start`
ข้อมูลเก็บใน volume `bmsprog-db` (ไม่หายเมื่อ `docker compose down`; ลบข้อมูลด้วย `down -v`)

หมายเหตุ: ถ้า `APP_PORT` ชนกับพอร์ตที่ระบบปฏิบัติการสงวนไว้ (Windows) ให้เปลี่ยนเป็นพอร์ตอื่น

## สร้างและจัดการผู้ใช้

```bash
npm run user add <username> <role> [ฝ่าย]   # role: EXEC | MANAGER | ADMIN ; MANAGER ต้องระบุฝ่าย
npm run user passwd <username>
npm run user disable <username>
```

ระบบจะถามรหัสผ่านแบบไม่แสดงตัวอักษร หรือกำหนดผ่านตัวแปร `USER_PASSWORD` (ไม่โต้ตอบ) ก็ได้
ใน docker: `docker compose exec -e USER_PASSWORD=... app npx tsx scripts/user.ts add somchai MANAGER "Health Flow"`

หมายเหตุ: หลังการเปลี่ยน `sessionVersion` ของผู้ใช้ (เช่น เปลี่ยนรหัสผ่านหรือปิดบัญชี) ผู้ใช้ที่ล็อกอินอยู่เดิมต้องล็อกอินใหม่

## ส่งรายงานด้วย API token

1. ล็อกอินเป็น MANAGER แล้วสร้าง token ที่หน้า โปรไฟล์ (การสร้าง token ต้องมี session ผ่านเบราว์เซอร์)
2. ส่งไฟล์ด้วย Bearer token:

```bash
export T=bmsp_xxxxxxxx
curl -X POST "http://localhost:3100/api/reports" \
  -H "Authorization: Bearer $T" \
  -H "Content-Type: text/markdown; charset=utf-8" \
  --data-binary @docs/templates/EXAMPLE-HF-ATLAS-RAM.md
```

ผลลัพธ์สำเร็จ: `{"accepted":true,"work_id":"HF-ATLAS-RAM","week":"...","version":1,...}`
ถ้ารูปแบบผิดจะได้ `accepted:false` พร้อมรายการ `errors` (บรรทัด + รหัสข้อผิดพลาด)

ข้อกำหนด: `report_date` ต้องอยู่ในสัปดาห์ปัจจุบันหรือสัปดาห์ก่อนหน้าเท่านั้น
ไม่เช่นนั้นจะถูกปฏิเสธด้วย `REPORT_TOO_OLD` (ตัวอย่างใน `docs/templates/` ต้องแก้ `report_date` ก่อนส่งจริง)
