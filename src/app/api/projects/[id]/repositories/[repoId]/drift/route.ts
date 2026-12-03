import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject, isReadOnly } from "@/lib/auth/rbac"
import { rateLimit } from "@/lib/rate-limit"
import { checkDrift } from "@/lib/prcheck/drift"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"
export const maxDuration = 120

// POST /api/projects/:id/repositories/:repoId/drift — scan now and compare with the last snapshot
// (for teams that haven't set up webhooks)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; repoId: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  const rl = rateLimit(`drift:${authCtx.id}`, { limit: 10, windowMs: 60_000 })
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })

  const { id, repoId } = await params
  if (!(await canAccessProject(authCtx, id))) return NextResponse.json({ error: "Project not found" }, { status: 404 })
  const r = await prisma.projectRepository.findUnique({ where: { id: repoId }, select: { projectId: true } })
  if (r?.projectId !== id) return NextResponse.json({ error: "Repository not found" }, { status: 404 })

  try {
    const outcome = await checkDrift(repoId)
    return NextResponse.json(outcome)
  } catch (err) {
    return NextResponse.json({ error: `Scan failed: ${(err as Error).message.slice(0, 300)}` }, { status: 502 })
  }
}
