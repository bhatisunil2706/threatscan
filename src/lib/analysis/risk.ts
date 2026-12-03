import type { Level } from "@/lib/analysis/library/types"

export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"

const VALUE: Record<Level, number> = { Low: 1, Medium: 2, High: 3 }

export function levelValue(l: string): number {
  return VALUE[(l as Level)] ?? 2
}

export function raise(l: Level): Level {
  return l === "Low" ? "Medium" : "High"
}

/** likelihood × impact, 1–9. */
export function riskScore(likelihood: string, impact: string): number {
  return levelValue(likelihood) * levelValue(impact)
}

/**
 * Same bands the original STRIDE prompt used:
 * High+High = CRITICAL; High+Medium = HIGH; Medium+Medium or Low+High = MEDIUM; else LOW.
 */
export function riskLevelFor(likelihood: string, impact: string): RiskLevel {
  const s = riskScore(likelihood, impact)
  if (s >= 9) return "CRITICAL"
  if (s >= 6) return "HIGH"
  if (s >= 3) return "MEDIUM"
  return "LOW"
}

const WEIGHT: Record<RiskLevel, number> = { CRITICAL: 10, HIGH: 5, MEDIUM: 2, LOW: 1 }

/**
 * Overall system risk, 0–100, from threats that are still open or in progress.
 * Saturating: 100 × (1 − e^(−weight/80)). One open critical ≈ 12, five ≈ 46,
 * ten highs ≈ 46, a backlog of 20 criticals ≈ 92. Resolved and accepted
 * threats don't count.
 */
export function systemRiskScore(
  threats: Array<{ riskLevel: string; mitigationStatus: string }>
): number {
  const weight = threats
    .filter((t) => t.mitigationStatus === "OPEN" || t.mitigationStatus === "IN_PROGRESS")
    .reduce((sum, t) => sum + (WEIGHT[t.riskLevel as RiskLevel] ?? 1), 0)
  return Math.round(100 * (1 - Math.exp(-weight / 80)))
}
