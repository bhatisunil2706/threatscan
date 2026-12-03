/**
 * Shared entry point used by the create, re-run and analyze routes.
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { buildDraftDfd, parseDfd, type Dfd } from "@/lib/analysis/dfd"
import { runAnalysis, type AnalysisResult } from "@/lib/analysis/engine"
import { isFramework, type Framework } from "@/lib/analysis/library"
import { saveAnalysis, type MergePlan } from "@/lib/analysis/persist"
import { notifySlackForProject } from "@/lib/integrations/slack"

type TmRow = {
  systemDescription: string
  techStack: unknown
  dataClassification: unknown
  userRoles: unknown
  externalDeps: unknown
  complianceReqs: unknown
  deploymentModel: unknown
  authMechanisms: unknown
  networkTopology: unknown
  prdContent: string | null
  dfd: unknown
  dfdConfirmedAt: Date | null
  engines: string[]
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

/** The confirmed DFD if there is one, else a draft rebuilt from the form fields. */
export function dfdFor(tm: TmRow): { dfd: Dfd; draft: boolean } {
  const stored = tm.dfdConfirmedAt ? parseDfd(tm.dfd) : null
  if (stored) return { dfd: stored, draft: false }
  const saved = parseDfd(tm.dfd)
  if (saved && saved.source !== "topology") return { dfd: saved, draft: true }
  return {
    dfd: buildDraftDfd({
      techStack: arr(tm.techStack),
      dataClassification: arr(tm.dataClassification),
      userRoles: arr(tm.userRoles),
      externalDeps: arr(tm.externalDeps),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      networkTopology: (tm.networkTopology as any) ?? null,
    }),
    draft: true,
  }
}

export function frameworksFrom(value: unknown, fallback: string[] = ["STRIDE"]): Framework[] {
  const list = arr(value).filter(isFramework)
  const fb = fallback.filter(isFramework)
  return list.length ? list : fb.length ? fb : ["STRIDE"]
}

export async function analyzeThreatModel(
  threatModelId: string,
  opts: { frameworks?: Framework[]; mode?: "ai" | "library" } = {}
): Promise<{ result: AnalysisResult; plan: MergePlan }> {
  const tm = await prisma.threatModel.findUniqueOrThrow({
    where: { id: threatModelId },
    include: { project: { select: { id: true, name: true } } },
  })
  const { dfd, draft } = dfdFor(tm)
  const frameworks = opts.frameworks?.length ? opts.frameworks : frameworksFrom(tm.engines)

  await prisma.threatModel.update({
    where: { id: threatModelId },
    data: {
      analysisStatus: "ANALYZING",
      engines: frameworks,
      // Store the draft so the diagram page shows exactly what was analysed
      ...(draft ? { dfd: dfd as unknown as Prisma.InputJsonValue } : {}),
    },
  })

  try {
    const result = await runAnalysis(
      dfd,
      {
        systemDescription: tm.systemDescription,
        techStack: arr(tm.techStack),
        dataClassification: arr(tm.dataClassification),
        userRoles: arr(tm.userRoles),
        complianceReqs: arr(tm.complianceReqs),
        deploymentModel: (tm.deploymentModel as Record<string, string>) ?? {},
        authMechanisms: arr(tm.authMechanisms),
        prdContent: tm.prdContent,
      },
      { frameworks, mode: opts.mode }
    )
    const plan = await saveAnalysis(threatModelId, result)

    const critical = result.threats.filter((t) => t.riskLevel === "CRITICAL")
    notifySlackForProject(prisma, tm.project.id, {
      event: "analysis_complete",
      projectName: tm.project.name,
      threatCount: result.threats.length,
      criticalCount: critical.length,
      highCount: result.threats.filter((t) => t.riskLevel === "HIGH").length,
    }).catch(() => {})
    // Only alert on critical threats that are new in this run
    const created = new Set(plan.create.map((t) => t.fingerprint))
    for (const t of critical.filter((c) => created.has(c.fingerprint))) {
      notifySlackForProject(prisma, tm.project.id, {
        event: "critical_threat",
        projectName: tm.project.name,
        threatTitle: t.title,
        threatRisk: t.riskLevel,
        threatComponent: t.affectedComponent,
      }).catch(() => {})
    }
    return { result, plan }
  } catch (err) {
    await prisma.threatModel.update({ where: { id: threatModelId }, data: { analysisStatus: "FAILED" } })
    throw err
  }
}
