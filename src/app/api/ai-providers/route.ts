import { NextResponse } from "next/server"
import { getAuthContext, isAdmin } from "@/lib/auth/rbac"
import { prisma } from "@/lib/prisma"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbIntegration = await prisma.integration.findFirst({
    where: { projectId: null, type: "AI_PROVIDER" as any, enabled: true },
  })

  if (dbIntegration?.settings) {
    const s = dbIntegration.settings as Record<string, string>
    const provider = s.provider ?? null
    return NextResponse.json({
      active: provider,
      model:  s.model ?? null,
    })
  }

  return NextResponse.json({ active: null, model: null })
}

// DELETE /api/ai-providers — disconnect (delete) the DB AI provider config
export async function DELETE(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdmin(authCtx.globalRole)) return NextResponse.json({ error: "Admin access required" }, { status: 403 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const existing = await prisma.integration.findFirst({
    where: { projectId: null, type: "AI_PROVIDER" as any },
  })
  if (!existing) return NextResponse.json({ ok: true })

  await prisma.integration.delete({ where: { id: existing.id } })
  return NextResponse.json({ ok: true })
}
