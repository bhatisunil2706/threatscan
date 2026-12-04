/**
 * The ThreatScan mark: scan-frame corners around a small data-flow graph, with one flagged element.
 * "light" is for light backgrounds, "dark" for dark ones (sidebar, dark mode).
 * Source of truth for the static files in public/ and docs/images (scripts/brand-assets.py).
 */
type Tone = "light" | "dark"

const COLORS: Record<Tone, { ink: string; flag: string }> = {
  light: { ink: "#3e63dd", flag: "#f0703f" },
  dark: { ink: "#8da4ef", flag: "#f0703f" },
}

export function LogoMark({ tone = "light", className, title }: { tone?: Tone; className?: string; title?: string }) {
  const { ink, flag } = COLORS[tone]
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path
        d="M6 20V10a4 4 0 0 1 4-4h10M44 6h10a4 4 0 0 1 4 4v10M58 44v10a4 4 0 0 1-4 4H44M20 58H10a4 4 0 0 1-4-4V44"
        fill="none"
        stroke={ink}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <path d="M21 24h22M21 24l11 18M43 24 32 42" stroke={ink} strokeWidth={3.2} strokeLinecap="round" />
      <circle cx={21} cy={24} r={5.5} fill={ink} />
      <circle cx={32} cy={42} r={5.5} fill={ink} />
      <circle cx={43} cy={24} r={6.5} fill={flag} />
    </svg>
  )
}

/** Mark plus the "ThreatScan" name. */
export function Logo({ tone = "light", className, markClassName = "h-7 w-7" }: { tone?: Tone; className?: string; markClassName?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className ?? ""}`}>
      <LogoMark tone={tone} className={markClassName} />
      <span>ThreatScan</span>
    </span>
  )
}
