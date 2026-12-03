import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext } from "@/lib/auth/rbac"
import { rateLimit } from "@/lib/rate-limit"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const schema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(200)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
})

// POST /api/me/password — change the signed-in user's password.
// Clears mustChangePassword; the client signs out so a fresh token is issued.
export async function POST(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const rl = rateLimit(`password-change:${authCtx.id}`, { limit: 10, windowMs: 15 * 60 * 1000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts. Please wait and try again." }, { status: 429 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }
  const { currentPassword, newPassword } = parsed.data

  if (currentPassword === newPassword) {
    return NextResponse.json({ error: "New password must be different from the current one" }, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { id: authCtx.id },
    select: { password: true },
  })
  if (!user?.password || !(await bcrypt.compare(currentPassword, user.password))) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 })
  }

  await prisma.user.update({
    where: { id: authCtx.id },
    data: { password: await bcrypt.hash(newPassword, 12), mustChangePassword: false },
  })

  return NextResponse.json({ ok: true })
}
