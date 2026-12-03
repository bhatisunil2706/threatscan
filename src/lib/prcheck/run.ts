/**
 * Pull-request check: read the PR's changed files, detect risk signals, ask
 * the TM Checker for a verdict (rules only if no AI is configured), store the
 * result and comment on the PR when the verdict is worth a reviewer's time.
 */

import { prisma } from "@/lib/prisma"
import { runCheckerAI } from "@/lib/ai/checker"
import { commentOnPullRequest, pullRequestFiles, type GitProviderKind } from "@/lib/integrations/git-providers"
import { detectSignals, ruleVerdict, SIGNAL_LABELS, type Signal } from "@/lib/prcheck/signals"

export type PrEvent = {
  provider: GitProviderKind
  repo: string
  prNumber: number
  headSha: string
  title: string
  url?: string | null
}

type Verdict = "REQUIRED" | "RECOMMENDED" | "NOT_REQUIRED"

const MARK = "<!-- threatscan-pr-check -->"

export function commentBody(opts: {
  verdict: Verdict
  reasons: string[]
  signals: Signal[]
  projectName: string
  projectUrl: string
  diagramUrl?: string
  stale?: boolean
}): string {
  const heading =
    opts.verdict === "REQUIRED"
      ? "🔴 **ThreatScan: this change needs a threat model review**"
      : opts.verdict === "RECOMMENDED"
        ? "🟠 **ThreatScan: a threat model review is recommended**"
        : "🟢 **ThreatScan: no threat model review needed**"
  const signalRows = opts.signals
    .map((s) => `| ${SIGNAL_LABELS[s.key]} | ${s.evidence.slice(0, 3).map((e) => `\`${e}\``).join(", ")} |`)
    .join("\n")
  return [
    MARK,
    heading,
    "",
    ...opts.reasons.slice(0, 5).map((r) => `- ${r}`),
    "",
    opts.signals.length ? `| Signal | Where |\n|---|---|\n${signalRows}` : "",
    "",
    opts.stale ? "⚠️ The linked threat model is already flagged as out of date after recent architecture changes." : "",
    opts.verdict !== "NOT_REQUIRED"
      ? `Next step: update the [data-flow diagram](${opts.diagramUrl ?? opts.projectUrl}) for **${opts.projectName}** if this change adds components, flows or data, then re-run the analysis.`
      : "",
    "",
    "<sub>Automated check by ThreatScan. Signals come from file paths and added lines; the verdict is advisory.</sub>",
  ]
    .filter((l, i, all) => !(l === "" && all[i - 1] === ""))
    .join("\n")
}

export async function runPrCheck(ev: PrEvent): Promise<Array<{ repositoryId: string; verdict: Verdict; commented: boolean }>> {
  const links = await prisma.projectRepository.findMany({
    where: { provider: ev.provider, repo: ev.repo, prChecks: true },
    include: { project: { select: { id: true, name: true } }, threatModel: { select: { id: true, staleSince: true } } },
  })
  if (!links.length) return []

  const files = await pullRequestFiles(ev.provider, ev.repo, ev.prNumber)
  const { signals, docsOnly } = detectSignals(files)

  let verdict: Verdict
  let reasons: string[]
  if (docsOnly || signals.length === 0) {
    verdict = "NOT_REQUIRED"
    reasons = [docsOnly ? "Only documentation or tests changed." : "No security-relevant signals in the changed files."]
  } else {
    try {
      const ai = await runCheckerAI({
        featureName: ev.title.slice(0, 200),
        description: [
          `Pull request #${ev.prNumber} in ${ev.repo} changes ${files.length} file(s).`,
          ...signals.map((s) => `${SIGNAL_LABELS[s.key]}: ${s.evidence.join(", ")}`),
          `Changed files: ${files.slice(0, 40).map((f) => `${f.path} (${f.status})`).join(", ")}`,
        ].join("\n"),
        signals: signals.map((s) => s.key),
      })
      verdict = (["REQUIRED", "RECOMMENDED", "NOT_REQUIRED"].includes(ai.verdict) ? ai.verdict : ruleVerdict(signals)) as Verdict
      reasons = Array.isArray(ai.reasons) && ai.reasons.length ? ai.reasons.map(String) : [`Signals: ${signals.map((s) => SIGNAL_LABELS[s.key]).join(", ")}.`]
    } catch {
      verdict = ruleVerdict(signals)
      reasons = [`Detected: ${signals.map((s) => SIGNAL_LABELS[s.key]).join(", ")}.`]
    }
  }

  const appBase = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const results: Array<{ repositoryId: string; verdict: Verdict; commented: boolean }> = []
  let commented = false

  for (const link of links) {
    const exists = await prisma.prCheck.findUnique({
      where: { repositoryId_prNumber_headSha: { repositoryId: link.id, prNumber: ev.prNumber, headSha: ev.headSha } },
    })
    if (exists) continue
    const previous = await prisma.prCheck.findFirst({
      where: { repositoryId: link.id, prNumber: ev.prNumber },
      orderBy: { createdAt: "desc" },
    })
    // Comment once per PR, then only when the verdict changes; stay quiet when nothing is needed
    const shouldComment =
      !commented &&
      ((previous ? previous.verdict !== verdict : verdict !== "NOT_REQUIRED"))

    let commentUrl: string | null = null
    if (shouldComment) {
      const projectUrl = `${appBase}/dashboard/projects/${link.project.id}`
      try {
        commentUrl = await commentOnPullRequest(
          ev.provider,
          ev.repo,
          ev.prNumber,
          commentBody({
            verdict,
            reasons,
            signals,
            projectName: link.project.name,
            projectUrl,
            diagramUrl: link.threatModel ? `${projectUrl}/threat-models/${link.threatModel.id}/dfd` : undefined,
            stale: !!link.threatModel?.staleSince,
          })
        )
        commented = true
      } catch (err) {
        console.error("[pr-check] comment failed:", (err as Error).message)
      }
    }
    await prisma.prCheck.create({
      data: {
        repositoryId: link.id,
        prNumber: ev.prNumber,
        headSha: ev.headSha.slice(0, 80),
        title: ev.title.slice(0, 300),
        url: ev.url?.slice(0, 500) ?? null,
        verdict,
        reasons: reasons.slice(0, 5).map((r) => r.slice(0, 500)),
        signals: signals.map((s) => s.key),
        commentUrl,
      },
    })
    results.push({ repositoryId: link.id, verdict, commented: shouldComment && commented })
  }
  return results
}
