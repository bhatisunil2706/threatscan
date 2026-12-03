import { STRIDE_PATTERNS } from "./stride"
import { PRIVACY_PATTERNS } from "./privacy"
import { AI_PATTERNS } from "./ai"
import type { Framework, ThreatPattern } from "./types"

export * from "./types"

export const ENGINES: Record<Framework, { label: string; description: string; patterns: ThreatPattern[] }> = {
  STRIDE: {
    label: "Application security (STRIDE)",
    description: "Spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege, per diagram element.",
    patterns: STRIDE_PATTERNS,
  },
  LINDDUN: {
    label: "Privacy (LINDDUN)",
    description: "Linking, identifying, non-repudiation, detecting, data disclosure, unawareness and non-compliance — wherever personal data is handled.",
    patterns: PRIVACY_PATTERNS,
  },
  AI: {
    label: "AI security",
    description: "OWASP Top 10 for LLM applications and MITRE ATLAS — for elements tagged LLM, agent, model, training data or vector store.",
    patterns: AI_PATTERNS,
  },
}

export const ALL_FRAMEWORKS = Object.keys(ENGINES) as Framework[]

const byId = new Map<string, ThreatPattern>()
for (const e of Object.values(ENGINES)) for (const p of e.patterns) byId.set(p.id, p)

export function getPattern(id: string): ThreatPattern | undefined {
  return byId.get(id)
}

export function isFramework(value: string): value is Framework {
  return (ALL_FRAMEWORKS as string[]).includes(value)
}
