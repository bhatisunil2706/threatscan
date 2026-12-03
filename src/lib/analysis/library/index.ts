import { STRIDE_PATTERNS } from "./stride"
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
    description: "Not available yet.",
    patterns: [],
  },
  AI: {
    label: "AI security",
    description: "Not available yet.",
    patterns: [],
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
