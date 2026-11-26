import bcrypt from "bcryptjs";
import { z } from "zod";

export const BCRYPT_COST = 12;
/** bcrypt silently ignores bytes past 72, so reject longer passwords. */
export const passwordSchema = z
  .string()
  .min(8, "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร")
  .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "รหัสผ่านต้องไม่เกิน 72 ไบต์ (UTF-8)");

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);
