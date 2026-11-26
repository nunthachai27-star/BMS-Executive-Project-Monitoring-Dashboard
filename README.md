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
#   AUTH_SECRET     (จำเป็น ยาว >= 32 ตัวอักษร และห้ามขึ้นต้นด้วย change-me: openssl rand -base64 32 — ถ้าไม่ผ่าน container จะไม่ start)
#   AUTH_URL        URL ที่ผู้ใช้เปิดจริง เช่น https://progress.example.com
#   APP_PORT        พอร์ตของแอปบนเครื่อง host (ค่าเริ่มต้น 3100)
#   APP_BIND        ที่อยู่ที่เปิดพอร์ต (ค่าเริ่มต้น 0.0.0.0; ตั้งเป็น 127.0.0.1 เมื่อรันหลัง reverse proxy)
#   TRUST_PROXY     ตั้งเป็น 1 เฉพาะเมื่อรันหลัง reverse proxy ที่ต่อ IP ลูกค้าท้าย X-Forwarded-For (ใช้จำกัดจำนวนครั้ง login ผิดต่อ IP; ถ้าปิด จะมีเพียงการหน่วงเวลาที่เพิ่มขึ้นตามจำนวนครั้งที่ผิดของ username โดยรหัสผ่านที่ถูกต้องยัง login ได้เสมอ; ค่าเริ่มต้นปิด)
#   ADMIN_USERNAME / ADMIN_PASSWORD  ใช้สร้าง ADMIN คนแรกเมื่อตารางผู้ใช้ยังว่าง (รหัสผ่าน 8–72 ไบต์ ห้ามขึ้นต้นด้วย change-me; ตั้งเองเท่านั้น)
docker compose up --build -d
```

ลำดับตอน start ของ container `app`: ตรวจ AUTH_SECRET, รอ DB (สูงสุด 30 ครั้ง x 2 วินาที), `prisma db push --skip-generate` (ครั้งเดียว ถ้าล้มเหลวจะหยุดพร้อมข้อความ), seed ฝ่าย, สร้าง admin คนแรก, `next start`
ข้อมูลเก็บใน volume `bmsprog-db` (ไม่หายเมื่อ `docker compose down`; ลบข้อมูลด้วย `down -v`)

หมายเหตุ: ถ้า `APP_PORT` ชนกับพอร์ตที่ระบบปฏิบัติการสงวนไว้ (Windows) ให้เปลี่ยนเป็นพอร์ตอื่น

## ย้ายไปใช้ prisma migrate

ตอนนี้ container ใช้ `prisma db push` ซึ่งไม่เก็บประวัติและจะหยุด (exit 1) เมื่อการเปลี่ยน schema อาจทำให้ข้อมูลหาย
ก่อนการเปลี่ยน schema แบบทำลายข้อมูลครั้งแรก ให้ทำ baseline migration:

```bash
mkdir -p prisma/migrations/0_init
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0_init/migration.sql
npx prisma migrate resolve --applied 0_init   # กับฐานข้อมูลที่ใช้งานอยู่
```

จากนั้นเปลี่ยน `docker-entrypoint.sh` ให้ใช้ `prisma migrate deploy` แทน `prisma db push`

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
