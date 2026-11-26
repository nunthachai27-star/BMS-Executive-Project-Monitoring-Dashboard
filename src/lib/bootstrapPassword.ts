import { passwordSchema } from "./password";

export const PLACEHOLDER_PREFIX = "change-me";

/** Returns a Thai error message when ADMIN_PASSWORD must not be used, else null. */
export function validateAdminPassword(pw: string): string | null {
  if (pw.toLowerCase().startsWith(PLACEHOLDER_PREFIX))
    return `ADMIN_PASSWORD ยังเป็นค่าตัวอย่าง (ขึ้นต้นด้วย "${PLACEHOLDER_PREFIX}") — ตั้งรหัสผ่านจริงใน .env ก่อนเริ่มระบบ`;
  const r = passwordSchema.safeParse(pw);
  return r.success ? null : `ADMIN_PASSWORD ใช้ไม่ได้: ${r.error.issues[0].message}`;
}
