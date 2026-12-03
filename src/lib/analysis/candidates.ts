/**
 * Deterministic candidate threats: every library pattern checked against every
 * DFD element it applies to. This is the grounded starting point the AI then
 * confirms, rejects or sharpens — and what keeps re-runs repeatable.
 */

import { crossesBoundary, nodeName, type Dfd } from "@/lib/analysis/dfd"
import { ENGINES, type ElementRef, type Framework, type Level, type ThreatPattern } from "@/lib/analysis/library"
import { raise, riskScore } from "@/lib/analysis/risk"

export type Candidate = {
  key: string            // `${pattern.id}@${elementId}` — the threat fingerprint
  pattern: ThreatPattern
  elementId: string
  elementName: string
  elementType: "node" | "flow"
  title: string
  likelihood: Level
  impact: Level
}

// Which tags make an element's compromise worse depends on the kind of threat:
// data-centric threats care about what is stored, identity threats about what access is gained.
const DATA_TAGS = new Set(["pii", "payment", "secrets", "training-data"])
const ACCESS_TAGS = new Set(["auth", "admin", "payment", "agent"])
const DATA_THREATS = new Set(["INFORMATION_DISCLOSURE", "TAMPERING"])
const ACCESS_THREATS = new Set(["SPOOFING", "ELEVATION_OF_PRIVILEGE"])
const SENSITIVE = /pii|personal|credential|password|token|secret|financial|payment|card|health|phi/i

function fill(template: string, name: string): string {
  return template.replaceAll("{name}", name)
}

function flowName(dfd: Dfd, flowId: string): string {
  const f = dfd.flows.find((x) => x.id === flowId)!
  return `${nodeName(dfd, f.from)} → ${nodeName(dfd, f.to)}${f.label ? ` (${f.label})` : ""}`
}

function applies(p: ThreatPattern, el: ElementRef, dfd: Dfd): boolean {
  if (el.type === "flow") {
    if (!p.kinds.includes("flow")) return false
  } else {
    if (!p.kinds.includes(el.node.kind)) return false
    if (p.anyTags?.length && !p.anyTags.some((t) => el.node.tags?.includes(t))) return false
  }
  return p.when ? p.when(el, dfd) : true
}

/**
 * Adjust the pattern's base scores using what the diagram says about the
 * element. Each piece of evidence moves a score at most one step, and only
 * when it is relevant to the kind of threat, so priors don't all drift to
 * High/High (a library-only run should still rank threats usefully).
 */
function score(p: ThreatPattern, el: ElementRef, dfd: Dfd): { likelihood: Level; impact: Level } {
  let likelihood = p.likelihood
  let impact = p.impact
  if (el.type === "node") {
    const n = el.node
    const tags = n.tags ?? []
    // Exposure is already part of most patterns' applicability test, so it is not
    // counted again here; missing authentication is the strong signal.
    if (n.auth && /^(none|no auth|anonymous)$/i.test(n.auth.trim()) && (ACCESS_THREATS.has(p.stride) || p.stride === "TAMPERING")) {
      likelihood = "High"
    }
    // Privacy patterns already require personal data, so tags don't raise them again
    const relevant =
      p.framework === "STRIDE" &&
      ((DATA_THREATS.has(p.stride) && tags.some((t) => DATA_TAGS.has(t))) ||
        (ACCESS_THREATS.has(p.stride) && tags.some((t) => ACCESS_TAGS.has(t))))
    if (relevant) impact = raise(impact)
  } else {
    const f = el.flow
    // Unencrypted is one step; crossing a trust boundary only matters when the channel isn't known to be protected
    if (f.encrypted === false) likelihood = raise(likelihood)
    if (crossesBoundary(dfd, f) && f.encrypted !== true) likelihood = raise(likelihood)
    if (f.authenticated === false && p.stride === "SPOOFING") likelihood = "High"
    if (DATA_THREATS.has(p.stride) && (f.data ?? []).some((d) => SENSITIVE.test(d))) impact = raise(impact)
  }
  return { likelihood, impact }
}

export function enumerateCandidates(dfd: Dfd, frameworks: Framework[]): Candidate[] {
  const patterns = frameworks.flatMap((f) => ENGINES[f]?.patterns ?? [])
  const elements: ElementRef[] = [
    ...dfd.nodes.map((node) => ({ type: "node" as const, node })),
    ...dfd.flows.map((flow) => ({ type: "flow" as const, flow })),
  ]
  const out: Candidate[] = []
  for (const el of elements) {
    const elementId = el.type === "node" ? el.node.id : el.flow.id
    const elementName = el.type === "node" ? el.node.name : flowName(dfd, el.flow.id)
    for (const p of patterns) {
      if (!applies(p, el, dfd)) continue
      const s = score(p, el, dfd)
      out.push({
        key: `${p.id}@${elementId}`,
        pattern: p,
        elementId,
        elementName,
        elementType: el.type,
        title: fill(p.title, elementName),
        ...s,
      })
    }
  }
  // Highest risk first, then stable by key so ordering never depends on luck
  return out.sort(
    (a, b) => riskScore(b.likelihood, b.impact) - riskScore(a.likelihood, a.impact) || a.key.localeCompare(b.key)
  )
}

export function candidateText(c: Candidate): { description: string; mitigation: string } {
  return {
    description: fill(c.pattern.description, c.elementName),
    mitigation: fill(c.pattern.mitigation, c.elementName),
  }
}
