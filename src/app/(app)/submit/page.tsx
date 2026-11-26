import { getPageUser } from "@/lib/pageUser";
import { SubmitDropzone } from "@/components/SubmitDropzone";

export const dynamic = "force-dynamic";

export default async function SubmitPage({ searchParams }: { searchParams: { work?: string } }) {
  await getPageUser();
  const w = typeof searchParams.work === "string" && /^[A-Z0-9-]{3,40}$/.test(searchParams.work) ? searchParams.work : undefined;
  return (
    <>
      <header className="page-header">
        <div>
          <h1>ส่งรายงาน</h1>
          <p className="muted">อัปโหลดไฟล์ความคืบหน้า (.md) เพื่อตรวจสอบก่อนยืนยันส่ง</p>
        </div>
      </header>
      <SubmitDropzone workHint={w} />
      <div className="card" style={{ marginTop: 16 }}>
        <h3 className="card-title">คำแนะนำ</h3>
        <ul>
          <li>
            <a href="/format">อ่านรูปแบบไฟล์ PROGRESS-FORMAT</a>
          </li>
          <li>
            <a href="/templates/PROGRESS-TEMPLATE.md" download>
              ดาวน์โหลดแม่แบบเปล่า
            </a>
          </li>
          <li>
            <a href="/templates/EXAMPLE-HF-ATLAS-RAM.md" download>
              ดาวน์โหลดไฟล์ตัวอย่าง
            </a>
          </li>
          <li>
            <strong>ห้ามใส่ข้อมูลผู้ป่วย</strong> ในไฟล์รายงาน
          </li>
        </ul>
      </div>
    </>
  );
}
