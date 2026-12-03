/**
 * Architecture drift: compare a fresh repository scan with the snapshot taken
 * last time, and flag the linked threat model when something security-relevant
 * changed (new services, exposure, connections or third-party dependencies).
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { scanRepositoryWith } from "@/lib/integrations/bitbucket"
import { getReader, type GitProviderKind } from "@/lib/integrations/git-providers"
import { notifySlackForProject } from "@/lib/integrations/slack"

export type Snapshot = {
  services: Array<{ name: string; type: string; internetFacing: boolean }>
  connections: string[]          // "from → to"
  externalDeps: string[]
  techStack: string[]
  authMechanisms: string[]
}

export type Drift = {
  addedServices: string[]
  removedServices: string[]
  newlyExposed: string[]
  addedConnections: string[]
  addedDependencies: string[]
  addedTech: string[]
  changedAuth: string[]
}

const lc = (s: string) => s.trim().toLowerCase()
const added = (before: string[], after: string[]) => {
  const b = new Set(before.map(lc))
  return [...new Set(after)].filter((x) => !b.has(lc(x)))
}

export function diffSnapshots(before: Snapshot, after: Snapshot): Drift {
  const beforeSvc = new Map(before.services.map((s) => [lc(s.name), s]))
  const afterSvc = new Map(after.services.map((s) => [lc(s.name), s]))
  return {
    addedServices: after.services.filter((s) => !beforeSvc.has(lc(s.name))).map((s) => `${s.name} (${s.type})`),
    removedServices: before.services.filter((s) => !afterSvc.has(lc(s.name))).map((s) => s.name),
    newlyExposed: after.services
      .filter((s) => s.internetFacing && beforeSvc.has(lc(s.name)) && !beforeSvc.get(lc(s.name))!.internetFacing)
      .map((s) => s.name),
    addedConnections: added(before.connections, after.connections),
    addedDependencies: added(before.externalDeps, after.externalDeps),
    addedTech: added(before.techStack, after.techStack),
    changedAuth: added(before.authMechanisms, after.authMechanisms),
  }
}

/** Changes that should make someone look at the threat model again. */
export function isSignificant(d: Drift): boolean {
  return (
    d.addedServices.length + d.removedServices.length + d.newlyExposed.length +
      d.addedConnections.length + d.addedDependencies.length + d.changedAuth.length >
    0
  )
}

export function describeDrift(d: Drift): string[] {
  const lines: string[] = []
  if (d.addedServices.length) lines.push(`New services: ${d.addedServices.join(", ")}`)
  if (d.newlyExposed.length) lines.push(`Now internet-facing: ${d.newlyExposed.join(", ")}`)
  if (d.addedConnections.length) lines.push(`New connections: ${d.addedConnections.slice(0, 6).join("; ")}`)
  if (d.addedDependencies.length) lines.push(`New external dependencies: ${d.addedDependencies.join(", ")}`)
  if (d.changedAuth.length) lines.push(`Auth changes: ${d.changedAuth.join(", ")}`)
  if (d.removedServices.length) lines.push(`Removed services: ${d.removedServices.join(", ")}`)
  if (d.addedTech.length) lines.push(`New technologies: ${d.addedTech.slice(0, 8).join(", ")}`)
  return lines
}

export async function takeSnapshot(provider: GitProviderKind, repo: string, branch: string): Promise<Snapshot> {
  const scan = await scanRepositoryWith(await getReader(provider, repo, branch), false)
  return {
    services: scan.services.map((s) => ({ name: s.name, type: s.type, internetFacing: !!s.internetFacing })),
    connections: scan.connections.map((c) => `${c.from} → ${c.to}`),
    externalDeps: scan.externalDeps,
    techStack: scan.techStack,
    authMechanisms: scan.authMechanisms,
  }
}

export type DriftOutcome =
  | { status: "baseline" }
  | { status: "unchanged" }
  | { status: "minor"; drift: Drift }
  | { status: "drift"; drift: Drift; lines: string[] }

/** Scan the repository's default branch and compare with the stored snapshot. */
export async function checkDrift(repositoryId: string): Promise<DriftOutcome> {
  const r = await prisma.projectRepository.findUniqueOrThrow({
    where: { id: repositoryId },
    include: { project: { select: { id: true, name: true } } },
  })
  const snap = await takeSnapshot(r.provider as GitProviderKind, r.repo, r.defaultBranch)
  const save = (extra: Prisma.ProjectRepositoryUpdateInput = {}) =>
    prisma.projectRepository.update({
      where: { id: r.id },
      data: { lastScan: snap as unknown as Prisma.InputJsonValue, lastScannedAt: new Date(), ...extra },
    })

  if (!r.lastScan) {
    await save()
    return { status: "baseline" }
  }
  const drift = diffSnapshots(r.lastScan as unknown as Snapshot, snap)
  await save()
  if (!isSignificant(drift)) {
    return describeDrift(drift).length ? { status: "minor", drift } : { status: "unchanged" }
  }

  const lines = describeDrift(drift)
  if (r.threatModelId) {
    const tm = await prisma.threatModel.findUnique({ where: { id: r.threatModelId }, select: { staleSince: true } })
    await prisma.threatModel.update({
      where: { id: r.threatModelId },
      data: {
        staleSince: tm?.staleSince ?? new Date(),
        driftSummary: { repo: r.repo, provider: r.provider, detectedAt: new Date().toISOString(), lines, drift } as unknown as Prisma.InputJsonValue,
      },
    })
  }
  notifySlackForProject(prisma, r.project.id, {
    event: "architecture_drift",
    projectName: r.project.name,
    repo: r.repo,
    driftLines: lines,
  }).catch(() => {})
  return { status: "drift", drift, lines }
}
