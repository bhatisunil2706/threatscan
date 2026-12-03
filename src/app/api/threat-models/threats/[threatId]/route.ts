import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isReadOnly, canAccessProject } from "@/lib/auth/rbac"
import { refreshRiskScore } from "@/lib/analysis/persist"
import { notifySlackForProject } from "@/lib/integrations/slack"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

const updateThreatSchema = z.object({
  mitigationStatus: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "ACCEPTED"]).optional(),
  mitigationNotes: z.string().optional(),
  assigneeId: z.string().nullable().optional(),
})

// PATCH /api/threat-models/threats/[threatId]
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ threatId: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { threatId } = await params
  const body = await req.json()
  const parsed = updateThreatSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  // Anyone who can see the project (and isn't read-only) can update status, notes and assignee
  const threat = await prisma.threat.findUnique({
    where: { id: threatId },
    include: { threatModel: { select: { projectId: true } } },
  })

  if (!threat || !(await canAccessProject(authCtx, threat.threatModel.projectId))) {
    return NextResponse.json({ error: "Threat not found" }, { status: 404 })
  }

  const updated = await prisma.threat.update({
    where: { id: threatId },
    data: parsed.data,
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      threatModel: { include: { project: true } },
    },
  })

  if (parsed.data.mitigationStatus) {
    await refreshRiskScore(updated.threatModelId)
  }

  // Slack: notify on mitigation status change (fire-and-forget)
  if (parsed.data.mitigationStatus) {
    notifySlackForProject(prisma, updated.threatModel.projectId, {
      event: "mitigation_change",
      projectName: updated.threatModel.project.name,
      threatTitle: updated.title,
      newStatus: parsed.data.mitigationStatus,
    }).catch(() => {})
  }

  return NextResponse.json({ threat: updated })
}

// DELETE /api/threat-models/threats/[threatId] — only manual threats can be deleted
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ threatId: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { threatId } = await params

  const threat = await prisma.threat.findFirst({
    where: { id: threatId, isManual: true },
    include: { threatModel: { select: { projectId: true } } },
  })

  if (!threat || !(await canAccessProject(authCtx, threat.threatModel.projectId))) {
    return NextResponse.json({ error: "Threat not found or not manually added" }, { status: 404 })
  }

  await prisma.threat.delete({ where: { id: threatId } })
  await refreshRiskScore(threat.threatModelId)
  return NextResponse.json({ success: true })
}
