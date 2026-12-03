import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { analyzeThreatModel } from "@/lib/analysis/run"
import { getAuthContext, isReadOnly, canAccessProject, canRunAnalysis } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import type { NextRequest } from "next/server"

import type { NetworkTopology } from "@/lib/ai/stride"

export const dynamic = 'force-dynamic'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req)
  const rl = rateLimit(`rerun:${ip}`, { limit: 10, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params

  // Load the existing threat model and verify ownership via project
  const threatModel = await prisma.threatModel.findUnique({
    where: { id },
    include: { project: { select: { creatorId: true } } },
  })

  if (!threatModel || !(await canAccessProject(authCtx, threatModel.projectId))) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }
  // Project creator, threat model author, or Security Champion and above
  const isOwner = threatModel.project.creatorId === authCtx.id || threatModel.createdById === authCtx.id
  if (!isOwner && !canRunAnalysis(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: Security Champion role or above required" }, { status: 403 })
  }
  if (threatModel.analysisStatus === "ANALYZING") {
    return NextResponse.json({ error: "Analysis is already running" }, { status: 409 })
  }

  // Parse optional field overrides from request body (for edit + re-run)
  type FieldOverrides = {
    systemDescription?: string
    techStack?: string[]
    dataClassification?: string[]
    userRoles?: string[]
    externalDeps?: string[]
    complianceReqs?: string[]
    deploymentModel?: Record<string, string>
    networkTopology?: NetworkTopology
    authMechanisms?: string[]
  }
  let overrides: FieldOverrides = {}
  try { overrides = await req.json() } catch { /* no body / not JSON */ }

  // If caller provided updated fields, persist them before re-running
  if (Object.keys(overrides).length > 0) {
    await prisma.threatModel.update({
      where: { id },
      data: {
        ...(overrides.systemDescription !== undefined ? { systemDescription: overrides.systemDescription } : {}),
        ...(overrides.techStack        !== undefined ? { techStack:        overrides.techStack }        : {}),
        ...(overrides.dataClassification !== undefined ? { dataClassification: overrides.dataClassification } : {}),
        ...(overrides.userRoles        !== undefined ? { userRoles:        overrides.userRoles }        : {}),
        ...(overrides.externalDeps     !== undefined ? { externalDeps:     overrides.externalDeps }     : {}),
        ...(overrides.complianceReqs   !== undefined ? { complianceReqs:   overrides.complianceReqs }   : {}),
        ...(overrides.deploymentModel  !== undefined ? { deploymentModel:  overrides.deploymentModel }  : {}),
        ...(overrides.networkTopology  !== undefined ? { networkTopology:  overrides.networkTopology as NetworkTopology }  : {}),
        ...(overrides.authMechanisms   !== undefined ? { authMechanisms:   overrides.authMechanisms }   : {}),
      },
    })
  }

  // Form fields changed and the diagram was never confirmed: rebuild the draft
  // diagram from the new fields. A confirmed diagram is kept as the source of truth.
  if (Object.keys(overrides).length > 0 && !threatModel.dfdConfirmedAt) {
    await prisma.threatModel.update({ where: { id }, data: { dfd: Prisma.DbNull } })
  }

  try {
    // Threats are matched by fingerprint so status, notes, assignee and Jira links survive
    await analyzeThreatModel(id)

    const updated = await prisma.threatModel.findUnique({
      where: { id },
      include: { threats: { include: { assignee: { select: { id: true, name: true, email: true } } } } },
    })

    return NextResponse.json({ threatModel: updated })
  } catch (error) {
    console.error("Re-run analysis failed:", error)

    await prisma.threatModel.update({
      where: { id },
      data: { analysisStatus: "FAILED" },
    })

    return NextResponse.json(
      { error: "AI analysis failed. Check your API key configuration." },
      { status: 500 }
    )
  }
}
