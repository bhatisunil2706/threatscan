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

const HIGH_IMPACT_TAGS = new Set(["pii", "payment", "secrets", "auth", "admin", "training-data", "model"])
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

/** Adjust the pattern's base scores using what the diagram says about the element. */
function score(p: ThreatPattern, el: ElementRef, dfd: Dfd): { likelihood: Level; impact: Level } {
  let likelihood = p.likelihood
  let impact = p.impact
  if (el.type === "node") {
    const n = el.node
    if (n.internetFacing) likelihood = raise(likelihood)
    if ((n.tags ?? []).some((t) => HIGH_IMPACT_TAGS.has(t))) impact = raise(impact)
    if (n.auth && /^none$/i.test(n.auth) && p.stride === "SPOOFING") likelihood = "High"
  } else {
    const f = el.flow
    if (f.encrypted === false) likelihood = raise(likelihood)
    if (f.authenticated === false && p.stride === "SPOOFING") likelihood = "High"
    if ((f.data ?? []).some((d) => SENSITIVE.test(d))) impact = raise(impact)
    if (crossesBoundary(dfd, f)) likelihood = raise(likelihood)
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
