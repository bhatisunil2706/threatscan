/**
 * Save an analysis result onto a threat model, keeping people's work.
 *
 * Threats are matched by fingerprint (pattern@element), or for older threats
 * without one, by normalised title. A matched threat keeps its mitigation
 * status, notes, assignee and Jira link; only the analysis text and scores are
 * refreshed. AI threats that no longer appear are removed only if nobody has
 * touched them (still OPEN, unassigned, not in Jira); otherwise they stay.
 * Manual threats are never touched.
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { AnalysisResult, AnalysisThreat } from "@/lib/analysis/engine"
import { systemRiskScore } from "@/lib/analysis/risk"
import { complianceTagsFor } from "@/lib/analysis/compliance"

export type ExistingThreat = {
  id: string
  title: string
  fingerprint: string | null
  isManual: boolean
  mitigationStatus: string
  assigneeId: string | null
  jiraIssueKey: string | null
}

export type MergePlan = {
  create: AnalysisThreat[]
  update: Array<{ id: string; threat: AnalysisThreat }>
  remove: string[]
  keptStale: string[]
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim()

export function planMerge(existing: ExistingThreat[], incoming: AnalysisThreat[]): MergePlan {
  const auto = existing.filter((e) => !e.isManual)
  const byFp = new Map(auto.filter((e) => e.fingerprint).map((e) => [e.fingerprint!, e]))
  const byTitle = new Map(auto.filter((e) => !e.fingerprint).map((e) => [norm(e.title), e]))
  const used = new Set<string>()
  const plan: MergePlan = { create: [], update: [], remove: [], keptStale: [] }

  for (const t of incoming) {
    const match = byFp.get(t.fingerprint) ?? byTitle.get(norm(t.title))
    if (match && !used.has(match.id)) {
      used.add(match.id)
      plan.update.push({ id: match.id, threat: t })
    } else {
      plan.create.push(t)
    }
  }
  for (const e of auto) {
    if (used.has(e.id)) continue
    const untouched = e.mitigationStatus === "OPEN" && !e.assigneeId && !e.jiraIssueKey
    if (untouched) plan.remove.push(e.id)
    else plan.keptStale.push(e.id)
  }
  return plan
}

function threatData(t: AnalysisThreat) {
  return {
    title: t.title,
    description: t.description,
    strideCategory: t.strideCategory,
    affectedComponent: t.affectedComponent,
    riskLevel: t.riskLevel,
    likelihood: t.likelihood,
    impact: t.impact,
    mitigation: t.mitigation,
    framework: t.framework,
    category: t.category,
    libraryId: t.libraryId,
    elementId: t.elementId,
    fingerprint: t.fingerprint,
    cweIds: t.cweIds,
    capecIds: t.capecIds,
    references: t.references as unknown as Prisma.InputJsonValue,
    riskScore: t.riskScore,
    complianceTags: complianceTagsFor(t),
  }
}

export async function saveAnalysis(threatModelId: string, result: AnalysisResult): Promise<MergePlan> {
  const existing = await prisma.threat.findMany({
    where: { threatModelId },
    select: {
      id: true,
      title: true,
      fingerprint: true,
      isManual: true,
      mitigationStatus: true,
      assigneeId: true,
      jiraIssueKey: true,
    },
  })
  const plan = planMerge(existing, result.threats)

  await prisma.$transaction(async (tx) => {
    if (plan.remove.length) await tx.threat.deleteMany({ where: { id: { in: plan.remove } } })
    for (const u of plan.update) {
      await tx.threat.update({ where: { id: u.id }, data: threatData(u.threat) })
    }
    if (plan.create.length) {
      await tx.threat.createMany({
        data: plan.create.map((t) => ({ threatModelId, ...threatData(t) })),
      })
    }
    const all = await tx.threat.findMany({
      where: { threatModelId },
      select: { riskLevel: true, mitigationStatus: true },
    })
    await tx.threatModel.update({
      where: { id: threatModelId },
      data: {
        aiProvider: result.provider,
        strideAnalysis: {
          summary: result.summary,
          stats: result.stats,
          trustBoundaries: result.trustBoundaries,
        } as unknown as Prisma.InputJsonValue,
        trustBoundaries: result.trustBoundaries as unknown as Prisma.InputJsonValue,
        analysisStatus: "COMPLETED",
        riskScore: systemRiskScore(all),
      },
    })
  }, { timeout: 60_000 })

  return plan
}

/** Recompute the stored system risk score after a status change. */
export async function refreshRiskScore(threatModelId: string): Promise<void> {
  const all = await prisma.threat.findMany({
    where: { threatModelId },
    select: { riskLevel: true, mitigationStatus: true },
  })
  await prisma.threatModel.update({ where: { id: threatModelId }, data: { riskScore: systemRiskScore(all) } })
}
