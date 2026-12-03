import { NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject, isReadOnly } from "@/lib/auth/rbac"
import { dfdSchema, layout, type Dfd } from "@/lib/analysis/dfd"
import { ALL_FRAMEWORKS, ENGINES } from "@/lib/analysis/library"
import { dfdFor, frameworksFrom } from "@/lib/analysis/run"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

async function load(req: NextRequest, id: string) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const tm = await prisma.threatModel.findUnique({ where: { id } })
  if (!tm || !(await canAccessProject(authCtx, tm.projectId))) {
    return { error: NextResponse.json({ error: "Threat model not found" }, { status: 404 }) }
  }
  return { authCtx, tm }
}

function engineList() {
  return ALL_FRAMEWORKS.map((f) => ({
    id: f,
    label: ENGINES[f].label,
    description: ENGINES[f].description,
    available: ENGINES[f].patterns.length > 0,
  }))
}

// GET /api/threat-models/:id/dfd — the confirmed diagram, or a draft built from the form
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const r = await load(req, id)
  if ("error" in r) return r.error
  const { dfd, draft } = dfdFor(r.tm)
  return NextResponse.json({
    dfd,
    draft,
    confirmedAt: r.tm.dfdConfirmedAt,
    engines: frameworksFrom(r.tm.engines),
    availableEngines: engineList(),
    analysisStatus: r.tm.analysisStatus,
  })
}

const putSchema = z.object({
  dfd: dfdSchema,
  confirm: z.boolean().optional(),
  engines: z.array(z.string()).max(5).optional(),
})

// PUT /api/threat-models/:id/dfd — save edits; confirm marks it ready for analysis.
// Saving without confirm clears an earlier confirmation.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const r = await load(req, id)
  if ("error" in r) return r.error
  if (isReadOnly(r.authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }

  const parsed = putSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return NextResponse.json({ error: `${issue.path.join(".")}: ${issue.message}` }, { status: 400 })
  }
  const dfd = layout({
    ...(parsed.data.dfd as Dfd),
    source: parsed.data.dfd.source === "topology" ? "manual" : parsed.data.dfd.source,
  })

  const updated = await prisma.threatModel.update({
    where: { id },
    data: {
      dfd: dfd as unknown as Prisma.InputJsonValue,
      dfdConfirmedAt: parsed.data.confirm ? new Date() : null,
      // Re-confirming the diagram after an architecture-drift alert clears it
      ...(parsed.data.confirm ? { staleSince: null, driftSummary: Prisma.DbNull } : {}),
      ...(parsed.data.engines ? { engines: frameworksFrom(parsed.data.engines) } : {}),
    },
    select: { dfdConfirmedAt: true, engines: true },
  })
  return NextResponse.json({ dfd, draft: !updated.dfdConfirmedAt, confirmedAt: updated.dfdConfirmedAt, engines: updated.engines })
}
