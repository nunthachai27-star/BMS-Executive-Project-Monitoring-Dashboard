import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, requireSession, HttpError } from "@/lib/session";
import { createToken } from "@/lib/tokens";
import { withErrors } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = withErrors(async (req: Request) => {
  const user = await requireUser(req);
  const tokens = await prisma.apiToken.findMany({
    where: { userId: user.id },
    select: { id: true, label: true, lastUsedAt: true, revokedAt: true, createdAt: true },
    orderBy: { id: "desc" },
  });
  return Response.json({ tokens });
});

export const POST = withErrors(async (req: Request) => {
  const user = await requireSession(req);
  const body = z
    .object({ label: z.string().trim().min(1).max(100) })
    .safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "label is required");
  const { id, token } = await createToken(user.id, body.data.label);
  return Response.json({ id, token }, { status: 201 });
});
