/**
 * One source for severity, status and category colours.
 * Class names map to CSS variables in globals.css, so light and dark mode
 * follow automatically. Chart colours are hex because SVG presentation
 * attributes can't read CSS variables; they're chosen to keep 3:1 contrast on
 * both light and dark surfaces.
 */

export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"

/** Badge / pill: tinted background, readable text, border. */
export const SEVERITY_BADGE: Record<string, string> = {
  CRITICAL: "risk-critical border",
  HIGH: "risk-high border",
  MEDIUM: "risk-medium border",
  LOW: "risk-low border",
}

/** Left edge stripe on cards: neutral card, severity on the edge. */
export const SEVERITY_EDGE: Record<string, string> = {
  CRITICAL: "sev-edge-critical",
  HIGH: "sev-edge-high",
  MEDIUM: "sev-edge-medium",
  LOW: "sev-edge-low",
}

/** Large numbers and scores. */
export const SEVERITY_TEXT: Record<string, string> = {
  CRITICAL: "sev-text-critical",
  HIGH: "sev-text-high",
  MEDIUM: "sev-text-medium",
  LOW: "sev-text-low",
}

/** Small dots and solid fills in HTML. */
export const SEVERITY_DOT: Record<string, string> = {
  CRITICAL: "bg-[var(--sev-critical-solid)]",
  HIGH: "bg-[var(--sev-high-solid)]",
  MEDIUM: "bg-[var(--sev-medium-solid)]",
  LOW: "bg-[var(--sev-low-solid)]",
}

/** Solid panels with white text. */
export const SEVERITY_SOLID: Record<string, string> = {
  CRITICAL: "bg-[var(--sev-critical-solid)] text-white border-transparent",
  HIGH: "bg-[var(--sev-high-solid)] text-white border-transparent",
  MEDIUM: "bg-[var(--sev-medium-solid)] text-white border-transparent",
  LOW: "bg-[var(--sev-low-solid)] text-white border-transparent",
}

/** Chart series colours (recharts). Darker = more severe. */
export const SEVERITY_CHART: Record<Severity, string> = {
  CRITICAL: "#a4161a",
  HIGH: "#e5522b",
  MEDIUM: "#d97706",
  LOW: "#8b8d98",
}

/** Sequential indigo ramp for category charts (no severity meaning). */
export const CATEGORY_CHART = ["#2a4396", "#3358d4", "#3e63dd", "#5472e4", "#6f8bea", "#8da4ef"]

export const STATUS_BADGE: Record<string, string> = {
  OPEN: "risk-low border",
  IN_PROGRESS: "status-info border",
  RESOLVED: "status-success border",
  ACCEPTED: "cat-neutral border border-[var(--border)]",
}

export const ENGINE_BADGE: Record<string, string> = {
  STRIDE: "cat-security",
  LINDDUN: "cat-privacy",
  AI: "cat-ai",
}

/** STRIDE categories are labels, not alarms: one neutral style. */
export const CATEGORY_BADGE = "cat-neutral"

/** Verdicts from the TM checker / PR checks reuse the severity ramp. */
export const VERDICT_BADGE: Record<string, string> = {
  REQUIRED: "risk-critical border",
  RECOMMENDED: "risk-medium border",
  NOT_REQUIRED: "status-success border",
}
