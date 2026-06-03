import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { runStrideAnalysis } from "@/lib/ai/stride"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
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
  const threatModel = await prisma.threatModel.findFirst({
    where: {
      id,
      project: { creatorId: token.id as string },
    },
    include: { threats: true },
  })

  if (!threatModel) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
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

  // Merge overrides into the in-memory snapshot used for the analysis call
  const analysisInput = {
    systemDescription:   overrides.systemDescription   ?? threatModel.systemDescription,
    techStack:           overrides.techStack           ?? (threatModel.techStack as string[]),
    dataClassification:  overrides.dataClassification  ?? (threatModel.dataClassification as string[]),
    userRoles:           overrides.userRoles           ?? (threatModel.userRoles as string[]),
    externalDeps:        overrides.externalDeps        ?? (threatModel.externalDeps as string[]),
    complianceReqs:      overrides.complianceReqs      ?? (threatModel.complianceReqs as string[]),
    deploymentModel:     overrides.deploymentModel     ?? (threatModel.deploymentModel as Record<string, string>),
    networkTopology:     overrides.networkTopology     ?? (threatModel.networkTopology as NetworkTopology | undefined) ?? undefined,
    authMechanisms:      overrides.authMechanisms      ?? (threatModel.authMechanisms as string[] | undefined) ?? undefined,
  }

  // Snapshot existing mitigation statuses keyed by normalised title
  // so we can re-apply them to matching threats after re-analysis.
  const mitigationSnapshot = new Map<string, { status: string; notes: string | null; assigneeId: string | null }>(
    threatModel.threats.map((t) => [
      t.title.toLowerCase().trim(),
      { status: t.mitigationStatus, notes: t.mitigationNotes, assigneeId: t.assigneeId ?? null },
    ])
  )

  // Reset status to ANALYZING (keep old threats visible until new ones arrive)
  await prisma.threatModel.update({
    where: { id },
    data: {
      analysisStatus: "ANALYZING",
      strideAnalysis: undefined,
      trustBoundaries: undefined,
      aiProvider: undefined,
    },
  })

  try {
    const { result, provider } = await runStrideAnalysis({
      ...analysisInput,
      dataFlowDiagram: threatModel.dataFlowDiagram ?? undefined,
      architectureDiagram: threatModel.architectureDiagram ?? undefined,
      prdContent: threatModel.prdContent ?? undefined,
    })

    // Delete old AI-generated threats, preserve manually added ones
    await prisma.threat.deleteMany({
      where: { threatModelId: id, isManual: false },
    })

    await prisma.$transaction([
      prisma.threatModel.update({
        where: { id },
        data: {
          aiProvider: provider,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          strideAnalysis: result as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          trustBoundaries: result.trustBoundaries as any,
          analysisStatus: "COMPLETED",
        },
      }),
      ...result.threats.map((t) => {
        // Restore mitigation progress if AI generated a threat with the same title
        const existing = mitigationSnapshot.get(t.title.toLowerCase().trim())
        return prisma.threat.create({
          data: {
            threatModelId: id,
            title: t.title,
            description: t.description,
            strideCategory: t.strideCategory,
            affectedComponent: t.affectedComponent,
            riskLevel: t.riskLevel,
            likelihood: t.likelihood,
            impact: t.impact,
            mitigation: t.mitigation,
            mitigationStatus: (existing?.status ?? "OPEN") as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "ACCEPTED",
            mitigationNotes: existing?.notes ?? undefined,
            assigneeId: existing?.assigneeId ?? undefined,
          },
        })
      }),
    ])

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
