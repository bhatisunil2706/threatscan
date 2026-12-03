import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject, canRunAnalysis, isReadOnly } from "@/lib/auth/rbac"
import { rateLimit } from "@/lib/rate-limit"
import { analyzeThreatModel, frameworksFrom } from "@/lib/analysis/run"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"
export const maxDuration = 300

const bodySchema = z.object({
  engines: z.array(z.string()).max(5).optional(),
  mode: z.enum(["ai", "library"]).optional(),
})

// POST /api/threat-models/:id/analyze — run the selected engines on the confirmed DFD.
// Allowed: the threat model's creator, or Security Champion and above.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const rl = rateLimit(`analyze:${authCtx.id}`, { limit: 6, windowMs: 60_000 })
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })

  const { id } = await params
  const tm = await prisma.threatModel.findUnique({
    where: { id },
    select: { projectId: true, createdById: true, dfdConfirmedAt: true, analysisStatus: true, engines: true },
  })
  if (!tm || !(await canAccessProject(authCtx, tm.projectId))) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }
  if (tm.createdById !== authCtx.id && !canRunAnalysis(authCtx.globalRole)) {
    return NextResponse.json(
      { error: "Access denied: only the creator or a Security Champion and above can run analysis" },
      { status: 403 }
    )
  }
  if (!tm.dfdConfirmedAt) {
    return NextResponse.json(
      { error: "Confirm the data-flow diagram before running analysis.", code: "DFD_NOT_CONFIRMED" },
      { status: 409 }
    )
  }
  if (tm.analysisStatus === "ANALYZING") {
    return NextResponse.json({ error: "Analysis is already running" }, { status: 409 })
  }

  const body = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })

  try {
    const { result, plan } = await analyzeThreatModel(id, {
      frameworks: frameworksFrom(body.data.engines, tm.engines),
      mode: body.data.mode,
    })
    return NextResponse.json({
      summary: result.summary,
      stats: result.stats,
      changes: {
        added: plan.create.length,
        updated: plan.update.length,
        removed: plan.remove.length,
        keptStale: plan.keptStale.length,
      },
    })
  } catch (err) {
    console.error("Analysis failed:", err)
    return NextResponse.json(
      { error: "Analysis failed. Check the AI provider configuration.", detail: (err as Error).message.slice(0, 300) },
      { status: 500 }
    )
  }
}
