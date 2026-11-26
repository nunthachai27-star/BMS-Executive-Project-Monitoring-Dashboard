import bcrypt from "bcryptjs";
import { z } from "zod";

export const BCRYPT_COST = 12;
export const passwordSchema = z.string().min(8, "password must be at least 8 characters").max(200);

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);
