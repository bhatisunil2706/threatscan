import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { MitigationStatus } from "@prisma/client"
import { getAuthContext, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const privileged = isAdmin(authCtx.globalRole) || authCtx.globalRole === "POLICY_MANAGER"

  // Build a project ID allow-list for non-privileged users
  let projectIdFilter: { projectId?: { in: string[] } } = {}
  let projectWhereClause: object = {}

  if (!privileged) {
    const scopeFilter = projectScopeFilter(authCtx.id, authCtx.scope)
    const accessibleProjects = await prisma.project.findMany({
      where: scopeFilter,
      select: { id: true },
    })
    const ids = accessibleProjects.map((p) => p.id)
    projectIdFilter = { projectId: { in: ids } }
    projectWhereClause = { id: { in: ids } }
  }

  // ── Shared enum arrays ──────────────────────────────────────────
  const openStatuses: MitigationStatus[] = [MitigationStatus.OPEN, MitigationStatus.IN_PROGRESS]

  // ── Summary tiles ──────────────────────────────────────────────
  const [
    projectCount,
    threatModelCount,
    userCount,
    openThreatCount,
    resolvedThreatCount,
  ] = await Promise.all([
    prisma.project.count({ where: projectWhereClause }),
    prisma.threatModel.count({ where: projectIdFilter }),
    privileged ? prisma.user.count() : Promise.resolve(undefined),
    prisma.threat.count({ where: { mitigationStatus: { in: openStatuses }, threatModel: projectIdFilter } }),
    prisma.threat.count({ where: { mitigationStatus: { in: [MitigationStatus.RESOLVED, MitigationStatus.ACCEPTED] }, threatModel: projectIdFilter } }),
  ])

  // ── Threat counts by risk level ──────────────────────────────────
  const threatScopeWhere = (extra: object) => ({
    ...extra,
    mitigationStatus: { in: openStatuses },
    threatModel: projectIdFilter,
  })

  const [critical, high, medium, low] = await Promise.all([
    prisma.threat.count({ where: threatScopeWhere({ riskLevel: "CRITICAL" }) }),
    prisma.threat.count({ where: threatScopeWhere({ riskLevel: "HIGH" }) }),
    prisma.threat.count({ where: threatScopeWhere({ riskLevel: "MEDIUM" }) }),
    prisma.threat.count({ where: threatScopeWhere({ riskLevel: "LOW" }) }),
  ])

  // ── Week-over-week deltas ────────────────────────────────────────
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)

  const scopedTrendWhere = (extra: object) => ({ ...extra, threatModel: projectIdFilter })

  const [criticalPrev, highPrev, mediumPrev] = await Promise.all([
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "CRITICAL", createdAt: { gte: twoWeeksAgo, lt: weekAgo } }) }),
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "HIGH",     createdAt: { gte: twoWeeksAgo, lt: weekAgo } }) }),
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "MEDIUM",   createdAt: { gte: twoWeeksAgo, lt: weekAgo } }) }),
  ])
  const [criticalCur, highCur, mediumCur] = await Promise.all([
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "CRITICAL", createdAt: { gte: weekAgo } }) }),
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "HIGH",     createdAt: { gte: weekAgo } }) }),
    prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "MEDIUM",   createdAt: { gte: weekAgo } }) }),
  ])

  // ── Funnel ──────────────────────────────────────────────────────
  const totalThreats = await prisma.threat.count({ where: { threatModel: projectIdFilter } })
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const overdueThreats = await prisma.threat.count({
    where: {
      mitigationStatus: { in: openStatuses },
      createdAt: { lt: thirtyDaysAgo },
      threatModel: projectIdFilter,
    },
  })
  const prioritized = critical + high

  // ── 8-week severity trend ────────────────────────────────────────
  const weeks: { label: string; start: Date; end: Date }[] = []
  for (let i = 7; i >= 0; i--) {
    const end = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000)
    const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000)
    weeks.push({
      label: end.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      start,
      end,
    })
  }

  const trendData = await Promise.all(
    weeks.map(async ({ label, start, end }) => {
      const [c, h, m, l] = await Promise.all([
        prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "CRITICAL", createdAt: { gte: start, lt: end } }) }),
        prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "HIGH",     createdAt: { gte: start, lt: end } }) }),
        prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "MEDIUM",   createdAt: { gte: start, lt: end } }) }),
        prisma.threat.count({ where: scopedTrendWhere({ riskLevel: "LOW",      createdAt: { gte: start, lt: end } }) }),
      ])
      return { label, CRITICAL: c, HIGH: h, MEDIUM: m, LOW: l }
    })
  )

  // ── STRIDE breakdown ─────────────────────────────────────────────
  const strideRaw = await prisma.threat.groupBy({
    by: ["strideCategory"],
    where: { mitigationStatus: { in: ["OPEN", "IN_PROGRESS"] }, threatModel: projectIdFilter },
    _count: { id: true },
  })
  const strideBreakdown = strideRaw.map((r) => ({
    category: r.strideCategory,
    count: r._count.id,
  }))

  return NextResponse.json({
    // tiles
    projectCount,
    threatModelCount,
    teamCount: 0,
    userCount: userCount ?? undefined,
    openThreatCount,
    resolvedThreatCount,
    // risk level cards
    riskCounts: { critical, high, medium, low },
    riskDeltas: {
      critical: criticalCur - criticalPrev,
      high: highCur - highPrev,
      medium: mediumCur - mediumPrev,
    },
    // funnel
    funnel: {
      total: totalThreats,
      open: openThreatCount,
      prioritized,
      overdue: overdueThreats,
    },
    // charts
    trendData,
    strideBreakdown,
  })
}
