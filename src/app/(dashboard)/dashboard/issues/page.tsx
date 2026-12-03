"use client"

import { SEVERITY_BADGE, SEVERITY_DOT, SEVERITY_SOLID, STATUS_BADGE } from "@/lib/ui/palette"
import { useEffect, useState, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Search, ChevronDown, ChevronUp, X, SlidersHorizontal,
  AlertTriangle, ArrowUpDown, ArrowUp, ArrowDown, Loader2,
  ShieldAlert, ExternalLink, Calendar, User, Layers, Tag,
  FolderOpen, ChevronRight, ShieldCheck, FileText,
} from "lucide-react"
import { format, formatDistanceToNow } from "date-fns"

// ── Types ────────────────────────────────────────────────────────────────────

type Issue = {
  id: string
  title: string
  description: string
  strideCategory: string
  riskLevel: string
  mitigationStatus: string
  mitigation: string
  mitigationNotes: string | null
  affectedComponent: string
  createdAt: string
  assignee: { id: string; name: string | null; email: string } | null
  threatModel: {
    id: string
    name: string
    project: { id: string; name: string }
  }
}

type FilterMeta = {
  riskLevels:         { value: string; count: number }[]
  strideCategories:   { value: string; count: number }[]
  mitigationStatuses: { value: string; count: number }[]
  frameworks?:        { value: string; count: number }[]
  compliance?:        { value: string; label: string; count: number }[]
  projects:           { id: string; name: string }[]
  threatModels:       { id: string; name: string; projectId: string }[]
}

type ActiveFilters = {
  riskLevel:        string[]
  strideCategory:   string[]
  mitigationStatus: string[]
  projectId:        string[]
  threatModelId:    string[]
  assigneeId:       string
  framework:        string[]
  compliance:       string[]
}

const FRAMEWORK_LABELS: Record<string, string> = { STRIDE: "Application security", LINDDUN: "Privacy", AI: "AI security" }

// ── Constants ─────────────────────────────────────────────────────────────────

const RISK_COLORS: Record<string, string> = SEVERITY_BADGE

const RISK_DOT: Record<string, string> = SEVERITY_DOT

const RISK_PANEL_COLORS: Record<string, string> = SEVERITY_SOLID

const STATUS_COLORS: Record<string, string> = STATUS_BADGE

const STRIDE_LABELS: Record<string, string> = {
  SPOOFING:               "Spoofing",
  TAMPERING:              "Tampering",
  REPUDIATION:            "Repudiation",
  INFORMATION_DISCLOSURE: "Info Disclosure",
  DENIAL_OF_SERVICE:      "Denial of Service",
  ELEVATION_OF_PRIVILEGE: "Elevation of Privilege",
}

const STATUS_LABELS: Record<string, string> = {
  OPEN:        "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED:    "Resolved",
  ACCEPTED:    "Accepted",
}

const RISK_ORDER   = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
const STRIDE_ORDER = [
  "SPOOFING", "TAMPERING", "REPUDIATION",
  "INFORMATION_DISCLOSURE", "DENIAL_OF_SERVICE", "ELEVATION_OF_PRIVILEGE",
]
const STATUS_ORDER = ["OPEN", "IN_PROGRESS", "RESOLVED", "ACCEPTED"]

// ── Helpers ───────────────────────────────────────────────────────────────────

function toggle(arr: string[], val: string) {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]
}

function totalFiltersActive(f: ActiveFilters) {
  return f.riskLevel.length + f.strideCategory.length +
    f.mitigationStatus.length + f.projectId.length + f.threatModelId.length + (f.assigneeId ? 1 : 0) +
    f.framework.length + f.compliance.length
}

// ── Sub-components ────────────────────────────────────────────────────────────

function FilterSection({
  title, children, defaultOpen = true,
}: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-[var(--border)] last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
      >
        {title}
        {open ? <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" /> : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />}
      </button>
      {open && <div className="px-4 pb-3 space-y-1">{children}</div>}
    </div>
  )
}

function FilterCheckbox({
  label, count, checked, onChange,
}: { label: string; count?: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center justify-between gap-2 py-1 cursor-pointer group">
      <div className="flex items-center gap-2">
        <input type="checkbox" checked={checked} onChange={onChange}
          className="rounded border-[var(--border)] text-blue-600 focus:ring-blue-500" />
        <span className={`text-sm ${checked ? "font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"}`}>
          {label}
        </span>
      </div>
      {count !== undefined && (
        <span className="text-xs text-[var(--text-muted)] tabular-nums">{count.toLocaleString()}</span>
      )}
    </label>
  )
}

function SortHeader({
  label, field, sortBy, sortDir, onSort,
}: { label: string; field: string; sortBy: string; sortDir: string; onSort: (f: string) => void }) {
  const active = sortBy === field
  return (
    <button onClick={() => onSort(field)}
      className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
      {label}
      {active
        ? sortDir === "asc"
          ? <ArrowUp className="h-3 w-3" />
          : <ArrowDown className="h-3 w-3" />
        : <ArrowUpDown className="h-3 w-3 opacity-40" />}
    </button>
  )
}

// ── Detail Panel ──────────────────────────────────────────────────────────────

function IssueDetailPanel({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [onClose])

  return (
    <div className="flex flex-col h-full border-l border-[var(--border)] bg-[var(--bg-surface)] animate-in slide-in-from-right duration-200">

      {/* ── Header ── */}
      <div className="px-5 pt-5 pb-4 border-b border-[var(--border)]">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-bold border ${RISK_PANEL_COLORS[issue.riskLevel] ?? "bg-slate-400 text-white"}`}>
              {issue.riskLevel.charAt(0) + issue.riskLevel.slice(1).toLowerCase()}
            </span>
            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_COLORS[issue.mitigationStatus] ?? "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}>
              {STATUS_LABELS[issue.mitigationStatus] ?? issue.mitigationStatus}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200">
              {STRIDE_LABELS[issue.strideCategory] ?? issue.strideCategory}
            </span>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
          {issue.title}
        </h2>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

        {/* Description */}
        {issue.description && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">Description</h3>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">{issue.description}</p>
          </section>
        )}

        {/* Mitigation */}
        {(issue.mitigation || issue.mitigationNotes) && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Mitigation
            </h3>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] divide-y divide-[var(--border)]">
              {issue.mitigation && (
                <div className="px-3 py-2.5">
                  <p className="text-xs text-[var(--text-muted)] mb-1 flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" /> Recommended action
                  </p>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">{issue.mitigation}</p>
                </div>
              )}
              {issue.mitigationNotes && (
                <div className="px-3 py-2.5">
                  <p className="text-xs text-[var(--text-muted)] mb-1 flex items-center gap-1">
                    <FileText className="h-3 w-3" /> Notes
                  </p>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">{issue.mitigationNotes}</p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Metadata grid */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-3">Details</h3>
          <div className="space-y-3">

            {/* Affected component */}
            {issue.affectedComponent && (
              <div className="flex items-start gap-3">
                <Layers className="h-4 w-4 text-[var(--text-muted)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-[var(--text-muted)] mb-0.5">Affected Component</p>
                  <p className="text-sm text-[var(--text-primary)] font-medium">{issue.affectedComponent}</p>
                </div>
              </div>
            )}

            {/* Project */}
            <div className="flex items-start gap-3">
              <FolderOpen className="h-4 w-4 text-[var(--text-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-0.5">Project / Threat Model</p>
                <p className="text-sm text-[var(--text-primary)] font-medium">{issue.threatModel.project.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">{issue.threatModel.name}</p>
              </div>
            </div>

            {/* Assignee */}
            <div className="flex items-start gap-3">
              <User className="h-4 w-4 text-[var(--text-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-0.5">Assignee</p>
                {issue.assignee ? (
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0">
                      {(issue.assignee.name ?? issue.assignee.email)[0].toUpperCase()}
                    </span>
                    <span className="text-sm text-[var(--text-primary)]">
                      {issue.assignee.name ?? issue.assignee.email}
                    </span>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--text-muted)]">Unassigned</p>
                )}
              </div>
            </div>

            {/* Detected */}
            <div className="flex items-start gap-3">
              <Calendar className="h-4 w-4 text-[var(--text-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-0.5">Detected</p>
                <p className="text-sm text-[var(--text-primary)]">
                  {format(new Date(issue.createdAt), "PPP")}
                  <span className="text-xs text-[var(--text-muted)] ml-2">
                    ({formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })})
                  </span>
                </p>
              </div>
            </div>

            {/* STRIDE */}
            <div className="flex items-start gap-3">
              <Tag className="h-4 w-4 text-[var(--text-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-0.5">STRIDE Category</p>
                <p className="text-sm text-[var(--text-primary)]">{STRIDE_LABELS[issue.strideCategory] ?? issue.strideCategory}</p>
              </div>
            </div>

          </div>
        </section>

      </div>

      {/* ── Footer ── */}
      <div className="px-5 py-4 border-t border-[var(--border)] bg-[var(--bg-subtle)]">
        <a
          href={`/dashboard/projects/${issue.threatModel.project.id}`}
          className="flex items-center justify-center gap-2 w-full px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <ExternalLink className="h-4 w-4" />
          View in Project
        </a>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function IssuesPage() {
  const searchParams = useSearchParams()
  const [issues, setIssues]           = useState<Issue[]>([])
  const [total, setTotal]             = useState(0)
  const [page, setPage]               = useState(1)
  const [pages, setPages]             = useState(1)
  const [loading, setLoading]         = useState(true)
  const [filterMeta, setFilterMeta]   = useState<FilterMeta | null>(null)
  const [search, setSearch]           = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [sortBy, setSortBy]           = useState("createdAt")
  const [sortDir, setSortDir]         = useState<"asc" | "desc">("desc")
  const [selected, setSelected]       = useState<Set<string>>(new Set())
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null)
  const [filters, setFilters]         = useState<ActiveFilters>(() => {
    // Initialize from URL params (e.g. from dashboard quick-filter links)
    const riskLevel = searchParams.getAll("riskLevel")
    return {
      riskLevel,
      strideCategory: [],
      mitigationStatus: [],
      projectId: [],
      threatModelId: [],
      assigneeId: "",
      framework: [],
      compliance: searchParams.getAll("compliance"),
    }
  })

  // Debounce search
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedSearch(search), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [search])

  const fetchIssues = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (debouncedSearch) params.set("search", debouncedSearch)
      filters.riskLevel.forEach((v) => params.append("riskLevel", v))
      filters.strideCategory.forEach((v) => params.append("strideCategory", v))
      filters.mitigationStatus.forEach((v) => params.append("mitigationStatus", v))
      filters.projectId.forEach((v) => params.append("projectId", v))
      filters.threatModelId.forEach((v) => params.append("threatModelId", v))
      if (filters.assigneeId) params.set("assigneeId", filters.assigneeId)
      filters.framework.forEach((v) => params.append("framework", v))
      filters.compliance.forEach((v) => params.append("compliance", v))
      params.set("sortBy", sortBy)
      params.set("sortDir", sortDir)
      params.set("page", String(page))

      const res  = await fetch(`/api/issues?${params}`)
      const data = await res.json()
      setIssues(data.issues || [])
      setTotal(data.total || 0)
      setPages(data.pages || 1)
      if (data.filters) setFilterMeta(data.filters)
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, filters, sortBy, sortDir, page])

  // Reset to page 1 on filter/sort change
  useEffect(() => { setPage(1) }, [debouncedSearch, filters, sortBy, sortDir])
  useEffect(() => { fetchIssues() }, [fetchIssues])

  // Update selectedIssue if issues refresh (e.g. status changed)
  useEffect(() => {
    if (selectedIssue) {
      const refreshed = issues.find((i) => i.id === selectedIssue.id)
      if (refreshed) setSelectedIssue(refreshed)
    }
  }, [issues]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSort = (field: string) => {
    if (sortBy === field) setSortDir((d) => d === "asc" ? "desc" : "asc")
    else { setSortBy(field); setSortDir("desc") }
  }

  const clearFilters = () => setFilters({
    riskLevel: [], strideCategory: [], mitigationStatus: [], projectId: [], threatModelId: [], assigneeId: "",
    framework: [], compliance: [],
  })

  const toggleAll = () => {
    if (selected.size === issues.length) setSelected(new Set())
    else setSelected(new Set(issues.map((i) => i.id)))
  }

  const activeFilterCount = totalFiltersActive(filters)

  const sortedRiskLevels = filterMeta?.riskLevels.slice().sort(
    (a, b) => RISK_ORDER.indexOf(a.value) - RISK_ORDER.indexOf(b.value)
  ) ?? []
  const sortedStride = filterMeta?.strideCategories.slice().sort(
    (a, b) => STRIDE_ORDER.indexOf(a.value) - STRIDE_ORDER.indexOf(b.value)
  ) ?? []
  const sortedStatuses = filterMeta?.mitigationStatuses.slice().sort(
    (a, b) => STATUS_ORDER.indexOf(a.value) - STATUS_ORDER.indexOf(b.value)
  ) ?? []

  return (
    <div className="flex gap-0 -m-6 min-h-[calc(100vh-4rem)]">

      {/* ── Filter Sidebar ──────────────────────────────────────────────────── */}
      <aside className="w-64 shrink-0 border-r border-[var(--border)] bg-[var(--bg-surface)] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <SlidersHorizontal className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && (
              <span className="ml-1 bg-blue-600 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">
                {activeFilterCount}
              </span>
            )}
          </div>
          {activeFilterCount > 0 && (
            <button onClick={clearFilters}
              className="text-xs text-[var(--text-muted)] hover:text-red-500 flex items-center gap-1 transition-colors">
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        <div className="px-4 py-2 border-b border-[var(--border)]">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issues..."
              className="w-full pl-7 pr-3 py-1.5 text-sm border border-[var(--border)] rounded-md bg-[var(--bg-subtle)] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {search && (
              <button onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)]">
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <FilterSection title="Severity">
            {sortedRiskLevels.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-1">No data</p>
            )}
            {sortedRiskLevels.map((r) => (
              <FilterCheckbox key={r.value}
                label={r.value.charAt(0) + r.value.slice(1).toLowerCase()}
                count={r.count}
                checked={filters.riskLevel.includes(r.value)}
                onChange={() => setFilters((f) => ({ ...f, riskLevel: toggle(f.riskLevel, r.value) }))}
              />
            ))}
          </FilterSection>

          <FilterSection title="STRIDE Category" defaultOpen={false}>
            {sortedStride.map((s) => (
              <FilterCheckbox key={s.value}
                label={STRIDE_LABELS[s.value] ?? s.value}
                count={s.count}
                checked={filters.strideCategory.includes(s.value)}
                onChange={() => setFilters((f) => ({ ...f, strideCategory: toggle(f.strideCategory, s.value) }))}
              />
            ))}
          </FilterSection>

          {(filterMeta?.frameworks?.length ?? 0) > 1 && (
            <FilterSection title="Engine" defaultOpen={false}>
              {filterMeta!.frameworks!.map((fw) => (
                <FilterCheckbox key={fw.value}
                  label={FRAMEWORK_LABELS[fw.value] ?? fw.value}
                  count={fw.count}
                  checked={filters.framework.includes(fw.value)}
                  onChange={() => setFilters((f) => ({ ...f, framework: toggle(f.framework, fw.value) }))}
                />
              ))}
            </FilterSection>
          )}

          {(filterMeta?.compliance?.length ?? 0) > 0 && (
            <FilterSection title="Compliance" defaultOpen={filters.compliance.length > 0}>
              {filterMeta!.compliance!.map((c) => (
                <FilterCheckbox key={c.value}
                  label={c.label}
                  count={c.count}
                  checked={filters.compliance.includes(c.value)}
                  onChange={() => setFilters((f) => ({ ...f, compliance: toggle(f.compliance, c.value) }))}
                />
              ))}
            </FilterSection>
          )}

          <FilterSection title="Status" defaultOpen={false}>
            {sortedStatuses.map((s) => (
              <FilterCheckbox key={s.value}
                label={STATUS_LABELS[s.value] ?? s.value}
                count={s.count}
                checked={filters.mitigationStatus.includes(s.value)}
                onChange={() => setFilters((f) => ({ ...f, mitigationStatus: toggle(f.mitigationStatus, s.value) }))}
              />
            ))}
          </FilterSection>

          <FilterSection title="Project" defaultOpen={false}>
            {(filterMeta?.projects ?? []).map((p) => (
              <FilterCheckbox key={p.id}
                label={p.name}
                checked={filters.projectId.includes(p.id)}
                onChange={() => setFilters((f) => ({ ...f, projectId: toggle(f.projectId, p.id) }))}
              />
            ))}
          </FilterSection>

          <FilterSection title="Threat Model" defaultOpen={false}>
            {(filterMeta?.projects ?? []).map((proj) => {
              const tms = (filterMeta?.threatModels ?? []).filter((tm) => tm.projectId === proj.id)
              if (tms.length === 0) return null
              return (
                <div key={proj.id} className="mb-2">
                  <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1">{proj.name}</p>
                  {tms.map((tm) => (
                    <FilterCheckbox key={tm.id}
                      label={tm.name}
                      checked={filters.threatModelId.includes(tm.id)}
                      onChange={() => setFilters((f) => ({ ...f, threatModelId: toggle(f.threatModelId, tm.id) }))}
                    />
                  ))}
                </div>
              )
            })}
            {(filterMeta?.threatModels ?? []).length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-1">No analyses yet</p>
            )}
          </FilterSection>
        </div>
      </aside>

      {/* ── Main Content ────────────────────────────────────────────────────── */}
      <div className="flex-1 flex min-w-0">

        {/* Table area */}
        <div className={`flex flex-col min-w-0 transition-all duration-200 ${selectedIssue ? "flex-[1_1_0%]" : "flex-1"}`}>

          {/* Top bar */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-3">
              <ShieldAlert className="h-5 w-5 text-red-500" />
              <h2 className="text-xl font-bold text-[var(--text-primary)]">Issues</h2>
              <span className="text-sm text-[var(--text-secondary)] bg-[var(--bg-subtle)] px-2.5 py-0.5 rounded-full font-medium">
                {loading ? "…" : total.toLocaleString()} total
              </span>
            </div>

            {activeFilterCount > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                {filters.riskLevel.map((v) => (
                  <Chip key={v} label={v.charAt(0) + v.slice(1).toLowerCase()}
                    onRemove={() => setFilters((f) => ({ ...f, riskLevel: f.riskLevel.filter((x) => x !== v) }))} />
                ))}
                {filters.strideCategory.map((v) => (
                  <Chip key={v} label={STRIDE_LABELS[v] ?? v}
                    onRemove={() => setFilters((f) => ({ ...f, strideCategory: f.strideCategory.filter((x) => x !== v) }))} />
                ))}
                {filters.framework.map((v) => (
                  <Chip key={`fw-${v}`} label={FRAMEWORK_LABELS[v] ?? v}
                    onRemove={() => setFilters((f) => ({ ...f, framework: f.framework.filter((x) => x !== v) }))} />
                ))}
                {filters.compliance.map((v) => (
                  <Chip key={`c-${v}`} label={filterMeta?.compliance?.find((c) => c.value === v)?.label ?? v}
                    onRemove={() => setFilters((f) => ({ ...f, compliance: f.compliance.filter((x) => x !== v) }))} />
                ))}
                {filters.mitigationStatus.map((v) => (
                  <Chip key={v} label={STATUS_LABELS[v] ?? v}
                    onRemove={() => setFilters((f) => ({ ...f, mitigationStatus: f.mitigationStatus.filter((x) => x !== v) }))} />
                ))}
                {filters.projectId.map((v) => {
                  const proj = filterMeta?.projects.find((p) => p.id === v)
                  return (
                    <Chip key={v} label={proj?.name ?? v}
                      onRemove={() => setFilters((f) => ({ ...f, projectId: f.projectId.filter((x) => x !== v) }))} />
                  )
                })}
                {filters.threatModelId.map((v) => {
                  const tm = filterMeta?.threatModels.find((t) => t.id === v)
                  return (
                    <Chip key={v} label={tm?.name ?? v}
                      onRemove={() => setFilters((f) => ({ ...f, threatModelId: f.threatModelId.filter((x) => x !== v) }))} />
                  )
                })}
                <button onClick={clearFilters}
                  className="text-xs text-[var(--text-secondary)] hover:text-red-500 transition-colors underline">
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)] border-b border-[var(--border)]">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox"
                      checked={issues.length > 0 && selected.size === issues.length}
                      onChange={toggleAll}
                      className="rounded border-[var(--border)] text-blue-600" />
                  </th>
                  <th className="w-28 px-3 py-3 text-left">
                    <SortHeader label="Severity" field="riskLevel" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="px-3 py-3 text-left">
                    <SortHeader label="Issue" field="title" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  {/* Hide project col when panel is open to save space */}
                  {!selectedIssue && (
                    <th className="w-44 px-3 py-3 text-left">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Project</span>
                    </th>
                  )}
                  <th className="w-36 px-3 py-3 text-left">
                    <SortHeader label="Status" field="mitigationStatus" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  {!selectedIssue && (
                    <th className="w-36 px-3 py-3 text-left">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Assignee</span>
                    </th>
                  )}
                  <th className="w-32 px-3 py-3 text-left">
                    <SortHeader label="Detected" field="createdAt" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="w-8 px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={selectedIssue ? 6 : 8} className="py-24 text-center">
                      <Loader2 className="h-8 w-8 animate-spin text-[var(--text-muted)] mx-auto" />
                      <p className="mt-3 text-sm text-[var(--text-muted)]">Loading issues…</p>
                    </td>
                  </tr>
                )}

                {!loading && issues.length === 0 && (
                  <tr>
                    <td colSpan={selectedIssue ? 6 : 8} className="py-24 text-center">
                      <AlertTriangle className="h-10 w-10 text-[var(--border)] mx-auto mb-3" />
                      <p className="text-[var(--text-secondary)] font-medium">No issues found</p>
                      <p className="text-sm text-[var(--text-muted)] mt-1">
                        {activeFilterCount > 0 || search
                          ? "Try adjusting your filters or search"
                          : "No completed threat models yet — run an analysis to see issues here"}
                      </p>
                      {(activeFilterCount > 0 || search) && (
                        <button onClick={() => { clearFilters(); setSearch("") }}
                          className="mt-3 text-sm text-blue-600 hover:underline">
                          Clear all filters
                        </button>
                      )}
                    </td>
                  </tr>
                )}

                {!loading && issues.map((issue, idx) => {
                  const isActive = selectedIssue?.id === issue.id
                  return (
                    <tr key={issue.id}
                      className={`border-b border-[var(--border)] cursor-pointer transition-colors group ${
                        isActive
                          ? "bg-[var(--accent)] border-l-2 border-l-[var(--primary)]"
                          : selected.has(issue.id)
                          ? "bg-[var(--accent)]"
                          : idx % 2 === 0
                          ? "bg-[var(--bg-surface)] hover:bg-[var(--accent)]"
                          : "bg-[var(--bg-base)] hover:bg-[var(--accent)]"
                      }`}
                      onClick={() => setSelectedIssue(isActive ? null : issue)}
                    >
                      {/* Checkbox */}
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox"
                          checked={selected.has(issue.id)}
                          onChange={() => setSelected((s) => {
                            const n = new Set(s)
                            n.has(issue.id) ? n.delete(issue.id) : n.add(issue.id)
                            return n
                          })}
                          className="rounded border-[var(--border)] text-blue-600"
                        />
                      </td>

                      {/* Severity */}
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold border ${RISK_COLORS[issue.riskLevel] ?? "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${RISK_DOT[issue.riskLevel] ?? "bg-slate-400"}`} />
                          {issue.riskLevel.charAt(0) + issue.riskLevel.slice(1).toLowerCase()}
                        </span>
                      </td>

                      {/* Issue name */}
                      <td className="px-3 py-3 max-w-xs">
                        <p className={`font-medium truncate transition-colors ${isActive ? "text-blue-700" : "text-[var(--text-primary)] group-hover:text-blue-700"}`}>
                          {issue.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-[var(--text-muted)]">{STRIDE_LABELS[issue.strideCategory] ?? issue.strideCategory}</span>
                          {issue.affectedComponent && !selectedIssue && (
                            <>
                              <span className="text-[var(--border)]">·</span>
                              <span className="text-xs text-[var(--text-muted)] truncate max-w-[140px]">{issue.affectedComponent}</span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Project — hidden when panel open */}
                      {!selectedIssue && (
                        <td className="px-3 py-3">
                          <p className="text-sm text-[var(--text-primary)] truncate font-medium">{issue.threatModel.project.name}</p>
                          <p className="text-xs text-[var(--text-muted)] truncate">{issue.threatModel.name}</p>
                        </td>
                      )}

                      {/* Status */}
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[issue.mitigationStatus] ?? "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}>
                          {STATUS_LABELS[issue.mitigationStatus] ?? issue.mitigationStatus}
                        </span>
                      </td>

                      {/* Assignee — hidden when panel open */}
                      {!selectedIssue && (
                        <td className="px-3 py-3">
                          {issue.assignee ? (
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0">
                                {(issue.assignee.name ?? issue.assignee.email)[0].toUpperCase()}
                              </span>
                              <span className="text-sm text-[var(--text-primary)] truncate">
                                {issue.assignee.name ?? issue.assignee.email}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
                          )}
                        </td>
                      )}

                      {/* Detected */}
                      <td className="px-3 py-3">
                        <span className="text-sm text-[var(--text-secondary)]" title={format(new Date(issue.createdAt), "PPP")}>
                          {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
                        </span>
                      </td>

                      {/* Chevron hint */}
                      <td className="px-2 py-3">
                        <ChevronRight className={`h-4 w-4 transition-colors ${isActive ? "text-blue-500" : "text-[var(--border)] group-hover:text-[var(--text-muted)]"}`} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pages > 1 && (
            <div className="flex items-center justify-between px-6 py-3 border-t border-[var(--border)] bg-[var(--bg-surface)]">
              <p className="text-sm text-[var(--text-secondary)]">
                Showing {((page - 1) * 25) + 1}–{Math.min(page * 25, total)} of {total.toLocaleString()} issues
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(pages, 7) }, (_, i) => {
                    const p = pages <= 7 ? i + 1
                      : page <= 4 ? i + 1
                      : page >= pages - 3 ? pages - 6 + i
                      : page - 3 + i
                    return (
                      <button key={p} onClick={() => setPage(p)}
                        className={`w-8 h-8 text-sm rounded transition-colors ${
                          p === page ? "bg-blue-600 text-white font-medium" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        }`}>
                        {p}
                      </button>
                    )
                  })}
                </div>
                <Button variant="outline" size="sm" disabled={page === pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* ── Detail Panel ────────────────────────────────────────────────── */}
        {selectedIssue && (
          <div className="w-96 shrink-0 flex flex-col border-l border-[var(--border)]">
            <IssueDetailPanel issue={selectedIssue} onClose={() => setSelectedIssue(null)} />
          </div>
        )}
      </div>
    </div>
  )
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs font-medium">
      {label}
      <button onClick={onRemove} className="hover:text-blue-900 transition-colors">
        <X className="h-3 w-3" />
      </button>
    </span>
  )
}
