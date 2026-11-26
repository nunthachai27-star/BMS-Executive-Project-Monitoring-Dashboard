import { PrismaClient } from "@prisma/client";

// reuse a single client across hot-reloads / route modules
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
