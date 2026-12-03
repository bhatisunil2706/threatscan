import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject } from "@/lib/auth/rbac"
import { buildGuidance, GUIDANCE_FORMATS, type GuidanceFormat } from "@/lib/export/guidance"
import { CONTROL_TITLES } from "@/lib/analysis/compliance"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/threat-models/:id/export?format=json|agents|claude|cursor|copilot
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const format = req.nextUrl.searchParams.get("format") ?? "json"

  const tm = await prisma.threatModel.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true } },
      threats: { include: { assignee: { select: { name: true, email: true } } }, orderBy: [{ riskLevel: "asc" }, { createdAt: "asc" }] },
    },
  })
  if (!tm || !(await canAccessProject(authCtx, tm.projectId))) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }
  const appBase = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const url = `${appBase}/dashboard/projects/${tm.projectId}?model=${tm.id}`
  const slug = tm.project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "threat-model"

  if (format === "json") {
    const doc = {
      schema: "threatscan.threat-model/v1",
      exportedAt: new Date().toISOString(),
      project: tm.project,
      threatModel: {
        id: tm.id,
        name: tm.name,
        version: tm.version,
        createdAt: tm.createdAt,
        systemDescription: tm.systemDescription,
        techStack: tm.techStack,
        dataClassification: tm.dataClassification,
        userRoles: tm.userRoles,
        externalDeps: tm.externalDeps,
        complianceReqs: tm.complianceReqs,
        deploymentModel: tm.deploymentModel,
        engines: tm.engines,
        riskScore: tm.riskScore,
        dataFlowDiagram: tm.dfd,
        diagramConfirmedAt: tm.dfdConfirmedAt,
        trustBoundaries: tm.trustBoundaries,
        analysis: tm.strideAnalysis,
        staleSince: tm.staleSince,
      },
      threats: tm.threats.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        framework: t.framework,
        category: t.category,
        strideCategory: t.strideCategory,
        element: { id: t.elementId, name: t.affectedComponent },
        riskLevel: t.riskLevel,
        likelihood: t.likelihood,
        impact: t.impact,
        riskScore: t.riskScore,
        mitigation: t.mitigation,
        status: t.mitigationStatus,
        notes: t.mitigationNotes,
        assignee: t.assignee,
        cwe: t.cweIds,
        capec: t.capecIds,
        references: t.references,
        compliance: t.complianceTags.map((tag) => ({ id: tag, title: CONTROL_TITLES[tag] ?? null })),
        jira: t.jiraIssueKey ? { key: t.jiraIssueKey, url: t.jiraIssueUrl } : null,
        manual: t.isManual,
        fingerprint: t.fingerprint,
      })),
    }
    return new NextResponse(JSON.stringify(doc, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-threat-model.json"`,
      },
    })
  }

  if (!(format in GUIDANCE_FORMATS)) {
    return NextResponse.json({ error: `Unknown format. Use json or ${Object.keys(GUIDANCE_FORMATS).join(", ")}` }, { status: 400 })
  }
  const fmt = format as GuidanceFormat
  const text = buildGuidance(fmt, {
    projectName: tm.project.name,
    modelName: tm.name,
    techStack: Array.isArray(tm.techStack) ? (tm.techStack as string[]) : [],
    generatedAt: new Date(),
    url,
    threats: tm.threats,
  })
  const filename = GUIDANCE_FORMATS[fmt].file.split("/").pop()!
  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  })
}
