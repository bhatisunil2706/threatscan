import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import { COMPLIANCE_FRAMEWORKS, tagsForFramework } from "@/lib/analysis/compliance"
import { MitigationStatus, RiskLevel, StrideCategory, Prisma } from "@prisma/client"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 25

export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const search          = searchParams.get("search")?.trim() || ""
  const riskLevels      = searchParams.getAll("riskLevel") as RiskLevel[]
  const strideCategories = searchParams.getAll("strideCategory") as StrideCategory[]
  const mitigationStatuses = searchParams.getAll("mitigationStatus") as MitigationStatus[]
  const projectIds      = searchParams.getAll("projectId")
  const threatModelIds  = searchParams.getAll("threatModelId")
  const assigneeId      = searchParams.get("assigneeId") || ""
  const compliance      = searchParams.getAll("compliance")   // framework keys, e.g. "PCI-DSS", "GDPR"
  const frameworks      = searchParams.getAll("framework")    // STRIDE | LINDDUN | AI
  const sortBy          = searchParams.get("sortBy") || "createdAt"
  const sortDir         = (searchParams.get("sortDir") || "desc") as "asc" | "desc"
  const page            = Math.max(1, parseInt(searchParams.get("page") || "1", 10))

  // ── 1. Determine accessible project IDs ─────────────────────────────────────
  let accessibleProjectWhere: Prisma.ProjectWhereInput = {}

  if (!isAdmin(authCtx.globalRole)) {
    accessibleProjectWhere = projectScopeFilter(authCtx.id, authCtx.scope)
  }

  // If caller filtered by specific projectIds, further restrict to accessible ones
  if (projectIds.length > 0) {
    accessibleProjectWhere = {
      AND: [
        accessibleProjectWhere,
        { id: { in: projectIds } },
      ],
    }
  }

  const accessibleProjects = await prisma.project.findMany({
    where: accessibleProjectWhere,
    select: { id: true },
  })
  const accessibleProjectIds = accessibleProjects.map((p) => p.id)

  if (!isAdmin(authCtx.globalRole) && accessibleProjectIds.length === 0) {
    return NextResponse.json({ issues: [], total: 0, page, pages: 0, filters: await buildFilterMeta([]) })
  }

  // ── 2. Build threat WHERE clause ─────────────────────────────────────────────
  const threatWhere: Prisma.ThreatWhereInput = {
    threatModel: {
      project: isAdmin(authCtx.globalRole) && projectIds.length === 0
        ? (projectIds.length > 0 ? { id: { in: projectIds } } : undefined)
        : { id: { in: accessibleProjectIds } },
      analysisStatus: "COMPLETED",
    },
  }

  if (search) {
    threatWhere.OR = [
      { title:            { contains: search, mode: "insensitive" } },
      { affectedComponent:{ contains: search, mode: "insensitive" } },
      { description:      { contains: search, mode: "insensitive" } },
      { threatModel: { project: { name: { contains: search, mode: "insensitive" } } } },
    ]
  }

  if (riskLevels.length > 0)         threatWhere.riskLevel         = { in: riskLevels }
  if (strideCategories.length > 0)   threatWhere.strideCategory    = { in: strideCategories }
  if (mitigationStatuses.length > 0) threatWhere.mitigationStatus  = { in: mitigationStatuses }
  if (assigneeId)                    threatWhere.assigneeId        = assigneeId
  if (threatModelIds.length > 0)     threatWhere.threatModelId     = { in: threatModelIds }
  if (frameworks.length > 0)         threatWhere.framework         = { in: frameworks }
  if (compliance.length > 0) {
    const tags = compliance.flatMap((fw) => tagsForFramework(fw))
    threatWhere.complianceTags = { hasSome: tags.length ? tags : ["__none__"] }
  }

  // ── 3. Sort ───────────────────────────────────────────────────────────────────
  const validSortFields: Record<string, Prisma.ThreatOrderByWithRelationInput> = {
    createdAt:        { createdAt: sortDir },
    riskLevel:        { riskLevel: sortDir },
    title:            { title: sortDir },
    mitigationStatus: { mitigationStatus: sortDir },
  }
  const orderBy = validSortFields[sortBy] ?? { createdAt: "desc" }

  // ── 4. Query ──────────────────────────────────────────────────────────────────
  const [total, issues] = await Promise.all([
    prisma.threat.count({ where: threatWhere }),
    prisma.threat.findMany({
      where: threatWhere,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        threatModel: {
          select: {
            id: true,
            name: true,
            project: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ])

  // ── 5. Build filter metadata (counts for sidebar badges) ─────────────────────
  const filterMeta = await buildFilterMeta(
    isAdmin(authCtx.globalRole) && projectIds.length === 0
      ? undefined
      : accessibleProjectIds,
    threatModelIds,
  )

  return NextResponse.json({
    issues,
    total,
    page,
    pages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
    filters: filterMeta,
  })
}

/** Counts per facet for the filter sidebar */
async function buildFilterMeta(accessibleProjectIds: string[] | undefined, selectedThreatModelIds?: string[]) {
  const projectFilter = accessibleProjectIds !== undefined
    ? { id: { in: accessibleProjectIds } }
    : undefined

  const threatModelFilter = {
    analysisStatus: "COMPLETED" as const,
    ...(projectFilter ? { project: projectFilter } : {}),
  }

  const [riskCounts, strideCounts, statusCounts, projects, threatModels, frameworkCounts, complianceCounts] = await Promise.all([
    prisma.threat.groupBy({
      by: ["riskLevel"],
      where: { threatModel: threatModelFilter },
      _count: true,
    }),
    prisma.threat.groupBy({
      by: ["strideCategory"],
      where: { threatModel: threatModelFilter },
      _count: true,
    }),
    prisma.threat.groupBy({
      by: ["mitigationStatus"],
      where: { threatModel: threatModelFilter },
      _count: true,
    }),
    prisma.project.findMany({
      where: projectFilter,
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.threatModel.findMany({
      where: {
        ...threatModelFilter,
        ...(selectedThreatModelIds && selectedThreatModelIds.length > 0 ? {} : {}),
      },
      select: { id: true, name: true, version: true, projectId: true },
      orderBy: [{ projectId: "asc" }, { createdAt: "desc" }],
    }),
    prisma.threat.groupBy({
      by: ["framework"],
      where: { threatModel: threatModelFilter },
      _count: true,
    }),
    Promise.all(
      (Object.keys(COMPLIANCE_FRAMEWORKS) as Array<keyof typeof COMPLIANCE_FRAMEWORKS>).map(async (fw) => ({
        value: fw,
        label: COMPLIANCE_FRAMEWORKS[fw],
        count: await prisma.threat.count({
          where: { threatModel: threatModelFilter, complianceTags: { hasSome: tagsForFramework(fw) } },
        }),
      }))
    ),
  ])

  return {
    riskLevels:         riskCounts.map((r) => ({ value: r.riskLevel, count: r._count })),
    strideCategories:   strideCounts.map((s) => ({ value: s.strideCategory, count: s._count })),
    mitigationStatuses: statusCounts.map((m) => ({ value: m.mitigationStatus, count: m._count })),
    frameworks:         frameworkCounts.map((f) => ({ value: f.framework, count: f._count })),
    compliance:         complianceCounts.filter((c) => c.count > 0),
    projects,
    threatModels:       threatModels.map((tm) => ({
      id: tm.id,
      name: tm.name || `v${tm.version}`,
      projectId: tm.projectId,
    })),
  }
}
