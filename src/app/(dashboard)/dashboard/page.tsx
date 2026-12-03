"use client"

import { SEVERITY_BADGE, SEVERITY_CHART, SEVERITY_TEXT, CATEGORY_CHART } from "@/lib/ui/palette"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  LabelList,
} from "recharts"
import {
  FolderKanban,
  Shield,
  Users,
  Plus,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle2,
  FileSearch,
} from "lucide-react"

type DashboardStats = {
  projectCount: number
  threatModelCount: number
  teamCount: number
  userCount: number
  openThreatCount: number
  resolvedThreatCount: number
  riskCounts: { critical: number; high: number; medium: number; low: number }
  riskDeltas: { critical: number; high: number; medium: number }
  funnel: { total: number; open: number; prioritized: number; overdue: number }
  trendData: { label: string; CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number }[]
  strideBreakdown: { category: string; count: number }[]
}

// Custom funnel shape — trapezoid that narrows left→right
function FunnelBar({
  x, y, width, height, fill, maxVal, value,
}: {
  x: number; y: number; width: number; height: number
  fill: string; maxVal: number; value: number
}) {
  const ratio = maxVal > 0 ? value / maxVal : 1
  const topH = height * ratio
  const offset = (height - topH) / 2
  const d = `M${x},${y + offset} L${x + width},${y} L${x + width},${y + height} L${x},${y + offset + topH} Z`
  return <path d={d} fill={fill} opacity={0.9} />
}

const STRIDE_LABELS: Record<string, string> = {
  SPOOFING: "Spoofing",
  TAMPERING: "Tampering",
  REPUDIATION: "Repudiation",
  INFORMATION_DISCLOSURE: "Info Disclosure",
  DENIAL_OF_SERVICE: "DoS",
  ELEVATION_OF_PRIVILEGE: "Privilege Esc.",
}

const STRIDE_COLORS = CATEGORY_CHART

function Delta({ val }: { val: number }) {
  if (val === 0) return <span className="flex items-center gap-0.5 text-[var(--text-muted)] text-xs"><Minus className="h-3 w-3" />0</span>
  if (val > 0) return <span className="flex items-center gap-0.5 text-red-500 text-xs"><TrendingUp className="h-3 w-3" />+{val}</span>
  return <span className="flex items-center gap-0.5 text-green-500 text-xs"><TrendingDown className="h-3 w-3" />{val}</span>
}

function fmt(n: number) {
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K"
  return n.toString()
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/api/stats/dashboard")
      .then((r) => r.json())
      .then(setStats)
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--border)] border-t-blue-600" />
      </div>
    )
  }

  const s = stats!

  // Build funnel bar data for recharts BarChart (horizontal custom shapes)
  const funnelSteps = s
    ? [
        { label: "Total Threats", value: s.funnel.total, pct: "100%", color: SEVERITY_CHART.CRITICAL },
        {
          label: "Open / Active",
          value: s.funnel.open,
          pct: s.funnel.total > 0 ? Math.round((s.funnel.open / s.funnel.total) * 100) + "%" : "0%",
          color: SEVERITY_CHART.HIGH,
        },
        {
          label: "Critical + High",
          value: s.funnel.prioritized,
          pct: s.funnel.total > 0 ? Math.round((s.funnel.prioritized / s.funnel.total) * 100) + "%" : "0%",
          color: SEVERITY_CHART.MEDIUM,
        },
        {
          label: "Overdue (>30d)",
          value: s.funnel.overdue,
          pct: s.funnel.total > 0 ? Math.round((s.funnel.overdue / s.funnel.total) * 100) + "%" : "0%",
          color: "#3e63dd",
        },
      ]
    : []

  const maxFunnel = funnelSteps[0]?.value || 1

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-[var(--text-secondary)]">Security posture across all projects</p>
        </div>
        <Link href="/dashboard/projects/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        </Link>
      </div>

      {/* ── Section 1: Asset summary tiles ───────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Projects", value: s.projectCount, icon: <FolderKanban className="h-4 w-4" />, href: "/dashboard/projects" },
          { label: "Threat Models", value: s.threatModelCount, icon: <FileSearch className="h-4 w-4" />, href: "/dashboard/projects" },
          { label: "Open Threats", value: s.openThreatCount, icon: <Shield className="h-4 w-4 text-red-500" />, href: "/dashboard/projects" },
          { label: "Resolved", value: s.resolvedThreatCount, icon: <CheckCircle2 className="h-4 w-4 text-green-500" />, href: "/dashboard/projects" },
          { label: "Users", value: s.userCount, icon: <Users className="h-4 w-4" />, href: "/dashboard/users" },
          { label: "Critical Threats", value: s.riskCounts.critical, icon: <AlertTriangle className="h-4 w-4 text-red-600" />, href: "/dashboard/projects" },
        ].map((tile) => (
          <Link key={tile.label} href={tile.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="pt-4 pb-4 text-center">
                <div className="flex justify-center mb-1 text-[var(--text-muted)]">{tile.icon}</div>
                <div className="text-2xl font-bold">{fmt(tile.value)}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">{tile.label}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* ── Section 2: Threat Status & Prioritization ─────────────── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">Threat Status &amp; Prioritization</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Risk level cards */}
            <div className="grid grid-cols-2 gap-3 lg:w-56 shrink-0">
              {[
                { label: "Critical", value: s.riskCounts.critical, delta: s.riskDeltas.critical, color: SEVERITY_TEXT.CRITICAL, bg: SEVERITY_BADGE.CRITICAL, rl: "CRITICAL" },
                { label: "High",     value: s.riskCounts.high,     delta: s.riskDeltas.high,     color: SEVERITY_TEXT.HIGH, bg: SEVERITY_BADGE.HIGH, rl: "HIGH" },
                { label: "Medium",   value: s.riskCounts.medium,   delta: s.riskDeltas.medium,   color: SEVERITY_TEXT.MEDIUM, bg: SEVERITY_BADGE.MEDIUM, rl: "MEDIUM" },
                { label: "Low",      value: s.riskCounts.low,      delta: 0,                     color: SEVERITY_TEXT.LOW, bg: SEVERITY_BADGE.LOW, rl: "LOW" },
              ].map((card) => (
                <Link key={card.label} href={`/dashboard/issues?riskLevel=${card.rl}`} className={`rounded-lg border p-3 ${card.bg} hover:ring-2 hover:ring-offset-1 hover:ring-blue-400 transition-all cursor-pointer block`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">{card.label}</span>
                    <Delta val={card.delta} />
                  </div>
                  <div className={`text-2xl font-bold ${card.color}`}>{fmt(card.value)}</div>
                </Link>
              ))}
              <div className="col-span-2 text-xs text-[var(--text-secondary)] pt-1">
                Total Open: <span className="font-semibold text-[var(--text-primary)]">{fmt(s.openThreatCount)}</span>
              </div>
            </div>

            {/* Funnel chart */}
            <div className="flex-1 min-h-[160px]">
              {/* Funnel top labels */}
              <div className="grid grid-cols-4 text-center mb-2">
                {funnelSteps.map((step) => (
                  <div key={step.label}>
                    <div className="text-xl font-bold text-[var(--text-primary)]">{fmt(step.value)}</div>
                    <div className="text-xs text-[var(--text-muted)]">{step.label}</div>
                    <div className="text-xs text-[var(--text-secondary)] font-medium">{step.pct}</div>
                  </div>
                ))}
              </div>

              {/* SVG funnel */}
              <div className="relative h-24 w-full">
                <svg width="100%" height="100%" viewBox="0 0 800 96" preserveAspectRatio="none">
                  {funnelSteps.map((step, i) => {
                    const segW = 800 / funnelSteps.length
                    const x = i * segW
                    const topRatio = step.value / maxFunnel
                    const nextRatio = funnelSteps[i + 1] ? funnelSteps[i + 1].value / maxFunnel : topRatio * 0.7
                    const fullH = 96
                    const topH = fullH * topRatio
                    const nextH = fullH * nextRatio
                    const topOff = (fullH - topH) / 2
                    const nextOff = (fullH - nextH) / 2
                    const d = `M${x},${topOff} L${x + segW},${nextOff} L${x + segW},${nextOff + nextH} L${x},${topOff + topH} Z`
                    return <path key={step.label} d={d} fill={step.color} opacity={0.85} />
                  })}
                </svg>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Section 3: Severity Trend + STRIDE breakdown ──────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Stacked area trend — takes 2/3 width */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Threat Severity Trend</CardTitle>
            <p className="text-xs text-[var(--text-secondary)]">New threats per week by severity (last 8 weeks)</p>
          </CardHeader>
          <CardContent>
            {s.trendData.every((d) => d.CRITICAL + d.HIGH + d.MEDIUM + d.LOW === 0) ? (
              <div className="flex flex-col items-center justify-center h-52 text-[var(--text-muted)]">
                <AlertTriangle className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm">No threat data yet</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={s.trendData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gCritical" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={SEVERITY_CHART.CRITICAL} stopOpacity={0.9} />
                      <stop offset="95%" stopColor={SEVERITY_CHART.CRITICAL} stopOpacity={0.5} />
                    </linearGradient>
                    <linearGradient id="gHigh" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={SEVERITY_CHART.HIGH} stopOpacity={0.9} />
                      <stop offset="95%" stopColor={SEVERITY_CHART.HIGH} stopOpacity={0.5} />
                    </linearGradient>
                    <linearGradient id="gMedium" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={SEVERITY_CHART.MEDIUM} stopOpacity={0.9} />
                      <stop offset="95%" stopColor={SEVERITY_CHART.MEDIUM} stopOpacity={0.5} />
                    </linearGradient>
                    <linearGradient id="gLow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={SEVERITY_CHART.LOW} stopOpacity={0.6} />
                      <stop offset="95%" stopColor={SEVERITY_CHART.LOW} stopOpacity={0.3} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    itemStyle={{ padding: "1px 0" }}
                  />
                  <Area type="monotone" dataKey="LOW"      stackId="1" stroke={SEVERITY_CHART.LOW} fill="url(#gLow)"      name="Low" />
                  <Area type="monotone" dataKey="MEDIUM"   stackId="1" stroke={SEVERITY_CHART.MEDIUM} fill="url(#gMedium)"   name="Medium" />
                  <Area type="monotone" dataKey="HIGH"     stackId="1" stroke={SEVERITY_CHART.HIGH} fill="url(#gHigh)"     name="High" />
                  <Area type="monotone" dataKey="CRITICAL" stackId="1" stroke={SEVERITY_CHART.CRITICAL} fill="url(#gCritical)" name="Critical" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* STRIDE breakdown bar chart — 1/3 width */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">STRIDE Breakdown</CardTitle>
            <p className="text-xs text-[var(--text-secondary)]">Open threats by category</p>
          </CardHeader>
          <CardContent>
            {s.strideBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-52 text-[var(--text-muted)]">
                <Shield className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm">No data yet</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  layout="vertical"
                  data={s.strideBreakdown.map((d) => ({ ...d, label: STRIDE_LABELS[d.category] ?? d.category }))}
                  margin={{ top: 0, right: 40, left: 4, bottom: 0 }}
                >
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={90} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="count" name="Threats" radius={[0, 4, 4, 0]}>
                    {s.strideBreakdown.map((_, i) => (
                      <Cell key={i} fill={STRIDE_COLORS[i % STRIDE_COLORS.length]} />
                    ))}
                    <LabelList dataKey="count" position="right" style={{ fontSize: 11 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
