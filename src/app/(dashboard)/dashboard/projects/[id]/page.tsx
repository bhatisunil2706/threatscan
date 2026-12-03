"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useParams, useSearchParams, useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ProjectRepositories } from "@/components/projects/ProjectRepositories"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ArrowLeft,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Download,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Loader2,
  Eye,
  EyeOff,
  Upload,
  ImageIcon,
  FileText,
  Plus,
  X,
  Send,
  Trash2,
  UserCheck,
  History,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  Clock,
  Plug,
  MessageSquare,
  Network,
} from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"

// ─── Types ───────────────────────────────────────────────────────────────────

type Assignee = { id: string; name: string | null; email: string }

type Threat = {
  id: string
  title: string
  description: string
  strideCategory: string
  affectedComponent: string
  riskLevel: string
  likelihood: string
  impact: string
  mitigation: string
  mitigationStatus: string
  mitigationNotes?: string
  isManual: boolean
  assignee?: Assignee | null
  jiraIssueKey?: string | null
  jiraIssueUrl?: string | null
  framework?: string
  category?: string | null
  cweIds?: string[]
  capecIds?: string[]
}

type Integration = {
  id: string
  type: "JIRA" | "SLACK"
  enabled: boolean
  settings: Record<string, string>
}

type ThreatModel = {
  id: string
  name?: string
  version: number
  analysisStatus: string
  systemDescription: string
  techStack: string[]
  dataClassification: string[]
  userRoles: string[]
  externalDeps: string[]
  complianceReqs: string[]
  deploymentModel: Record<string, string>
  aiProvider?: string
  strideAnalysis?: { summary: string }
  riskScore?: number | null
  staleSince?: string | null
  driftSummary?: { repo?: string; lines?: string[]; detectedAt?: string } | null
  dfdConfirmedAt?: string | null
  engines?: string[]
  architectureDiagram?: string
  prdContent?: string
  prdFileName?: string
  threats: Threat[]
  _count?: { comments: number }
  createdAt: string
}

type Project = {
  id: string
  name: string
  description: string
  status: string
  businessCriticality?: string
  tags: string[]
  creator?: { name: string; email: string }
  owner?: { id: string; name: string; email: string }
  _count?: { watchers: number }
  threatModels: ThreatModel[]
}

type TrendWeek = {
  week: string
  CRITICAL: number
  HIGH: number
  MEDIUM: number
  LOW: number
}

type Comment = {
  id: string
  content: string
  createdAt: string
  user: { id: string; name: string | null; email: string }
}

// ─── Constants ────────────────────────────────────────────────────────────────

// Uses CSS custom properties defined in globals.css (.risk-* utility classes)
const riskColors: Record<string, string> = {
  CRITICAL: "risk-critical border",
  HIGH: "risk-high border",
  MEDIUM: "risk-medium border",
  LOW: "risk-low border",
}

const strideBadge: Record<string, string> = {
  SPOOFING:               "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  TAMPERING:              "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  REPUDIATION:            "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  INFORMATION_DISCLOSURE: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  DENIAL_OF_SERVICE:      "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  ELEVATION_OF_PRIVILEGE: "bg-pink-100 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300",
}

const mitigationStatusOptions = ["OPEN", "IN_PROGRESS", "RESOLVED", "ACCEPTED"] as const

const STRIDE_CATEGORIES = [
  "SPOOFING",
  "TAMPERING",
  "REPUDIATION",
  "INFORMATION_DISCLOSURE",
  "DENIAL_OF_SERVICE",
  "ELEVATION_OF_PRIVILEGE",
]

const PAGE_SIZE = 20

// ─── CVSS-style score (simplified) ───────────────────────────────────────────

function cvssScore(likelihood: string, impact: string, riskLevel: string): number {
  const riskBase: Record<string, number> = { CRITICAL: 9.0, HIGH: 7.0, MEDIUM: 4.0, LOW: 1.5 }
  const likelihoodMult: Record<string, number> = { High: 1.0, Medium: 0.7, Low: 0.4 }
  const impactMult: Record<string, number> = { High: 1.0, Medium: 0.7, Low: 0.4 }
  const base = riskBase[riskLevel] ?? 5.0
  const lm = likelihoodMult[likelihood] ?? 0.7
  const im = impactMult[impact] ?? 0.7
  return Math.min(10, +(base * lm * im).toFixed(1))
}

function cvssColor(score: number): string {
  if (score >= 9) return "text-red-500 dark:text-red-400 font-bold"
  if (score >= 7) return "text-orange-500 dark:text-orange-400 font-semibold"
  if (score >= 4) return "text-yellow-600 dark:text-yellow-400"
  return "text-green-600 dark:text-green-400"
}

// ─── Threat row ───────────────────────────────────────────────────────────────

function ThreatRow({
  threat,
  members,
  jiraEnabled,
  onUpdate,
  onDelete,
  onAssign,
  onJiraPush,
}: {
  threat: Threat
  members: Assignee[]
  jiraEnabled: boolean
  onUpdate: (id: string, status: string) => void
  onDelete: (id: string) => void
  onAssign: (id: string, assigneeId: string | null) => void
  onJiraPush: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [pushingJira, setPushingJira] = useState(false)
  const score = cvssScore(threat.likelihood, threat.impact, threat.riskLevel)

  const handleJiraPush = async () => {
    setPushingJira(true)
    try {
      await onJiraPush(threat.id)
    } finally {
      setPushingJira(false)
    }
  }

  return (
    <div className={`rounded-lg border p-4 space-y-2 ${riskColors[threat.riskLevel]}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            {threat.framework && threat.framework !== "STRIDE" ? (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                {threat.framework === "LINDDUN" ? "Privacy" : threat.framework === "AI" ? "AI" : threat.framework} · {threat.category}
              </span>
            ) : (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${strideBadge[threat.strideCategory] || "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}>
                {threat.strideCategory.replace(/_/g, " ")}
              </span>
            )}
            <span className="text-xs text-[var(--text-muted)]">{threat.affectedComponent}</span>
            {threat.isManual && (
              <span className="rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 px-2 py-0.5 text-xs font-medium">Manual</span>
            )}
            <span className={`text-xs ${cvssColor(score)}`}>CVSS ~{score}</span>
            {(threat.cweIds ?? []).slice(0, 3).map((cwe) => (
              <a
                key={cwe}
                href={`https://cwe.mitre.org/data/definitions/${cwe.replace("CWE-", "")}.html`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-xs text-[var(--text-muted)] underline decoration-dotted hover:text-blue-600"
              >
                {cwe}
              </a>
            ))}
            {(threat.capecIds ?? []).slice(0, 2).map((capec) => (
              <a
                key={capec}
                href={`https://capec.mitre.org/data/definitions/${capec.replace("CAPEC-", "")}.html`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-xs text-[var(--text-muted)] underline decoration-dotted hover:text-blue-600"
              >
                {capec}
              </a>
            ))}
          </div>
          <p className="font-medium text-sm">{threat.title}</p>
          {threat.assignee && (
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <UserCheck className="h-3 w-3" />
              {threat.assignee.name || threat.assignee.email}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-xs font-semibold px-2 py-1 rounded border ${riskColors[threat.riskLevel]}`}>
            {threat.riskLevel}
          </span>
          <select
            value={threat.mitigationStatus}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(threat.id, e.target.value)}
            className="form-control text-xs w-auto"
          >
            {mitigationStatusOptions.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
            ))}
          </select>
          {threat.isManual && (
              <button
                onClick={() => onDelete(threat.id)}
                className="text-red-400 hover:text-red-600"
                title="Delete manual threat"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            {/* Jira */}
            {threat.jiraIssueKey ? (
              <a
                href={threat.jiraIssueUrl ?? "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                title={`Jira: ${threat.jiraIssueKey}`}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {threat.jiraIssueKey}
              </a>
            ) : jiraEnabled ? (
              <button
                onClick={handleJiraPush}
                disabled={pushingJira}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-blue-600 border border-[var(--border)] rounded px-2 py-0.5 bg-[var(--bg-surface)]"
                title="Create Jira issue"
              >
                {pushingJira ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plug className="h-3 w-3" />}
                Jira
              </button>
            ) : null}
            <button onClick={() => setExpanded(!expanded)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
        </div>
      </div>

      {expanded && (
        <div className="pt-2 space-y-3 text-sm">
          <div>
            <p className="font-medium text-[var(--text-primary)] mb-1">Description</p>
            <p className="text-[var(--text-secondary)]">{threat.description}</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="font-medium text-[var(--text-primary)]">Likelihood</p>
              <p className="text-[var(--text-secondary)]">{threat.likelihood}</p>
            </div>
            <div>
              <p className="font-medium text-[var(--text-primary)]">Impact</p>
              <p className="text-[var(--text-secondary)]">{threat.impact}</p>
            </div>
            <div>
              <p className="font-medium text-[var(--text-primary)]">CVSS Score</p>
              <p className={cvssColor(score)}>{score} / 10</p>
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3 border border-[var(--border)]">
            <p className="font-medium text-[var(--text-primary)] mb-1 flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" /> Mitigation
            </p>
            <p className="text-[var(--text-secondary)]">{threat.mitigation}</p>
          </div>
          {members.length > 0 && (
            <div className="flex items-center gap-2">
              <Label className="text-xs shrink-0">Assign to:</Label>
              <select
                value={threat.assignee?.id ?? ""}
                onChange={(e) => onAssign(threat.id, e.target.value || null)}
                className="form-control text-xs flex-1"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name || m.email}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Add Threat Modal ─────────────────────────────────────────────────────────

function AddThreatModal({
  threatModelId,
  onClose,
  onAdded,
}: {
  threatModelId: string
  onClose: () => void
  onAdded: (threat: Threat) => void
}) {
  const [form, setForm] = useState({
    title: "",
    description: "",
    strideCategory: "SPOOFING",
    affectedComponent: "",
    riskLevel: "MEDIUM",
    likelihood: "Medium",
    impact: "Medium",
    mitigation: "",
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const submit = async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`/api/threat-models/${threatModelId}/threats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to add threat")
      onAdded(data.threat)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add threat")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--bg-surface)] rounded-xl shadow-xl border border-[var(--border)] w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-[var(--border)]">
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">Add Manual Threat</h3>
          <button onClick={onClose}><X className="h-5 w-5 text-[var(--text-muted)]" /></button>
        </div>
        <div className="p-5 space-y-4">
          {error && <p className="text-sm text-red-600 bg-red-50 dark:bg-red-900/30 dark:text-red-300 p-2 rounded">{error}</p>}
          <div className="space-y-1">
            <Label>Title *</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. SQL injection via search endpoint" />
          </div>
          <div className="space-y-1">
            <Label>Description *</Label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="form-control resize-none" placeholder="Describe the threat scenario in detail..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>STRIDE Category</Label>
              <select value={form.strideCategory} onChange={(e) => setForm({ ...form, strideCategory: e.target.value })} className="form-control">
                {STRIDE_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Risk Level</Label>
              <select value={form.riskLevel} onChange={(e) => setForm({ ...form, riskLevel: e.target.value })} className="form-control">
                {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Affected Component *</Label>
            <Input value={form.affectedComponent} onChange={(e) => setForm({ ...form, affectedComponent: e.target.value })} placeholder="e.g. Search API, Authentication Service" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Likelihood</Label>
              <select value={form.likelihood} onChange={(e) => setForm({ ...form, likelihood: e.target.value })} className="form-control">
                {["High", "Medium", "Low"].map((l) => <option key={l}>{l}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Impact</Label>
              <select value={form.impact} onChange={(e) => setForm({ ...form, impact: e.target.value })} className="form-control">
                {["High", "Medium", "Low"].map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Mitigation *</Label>
            <textarea rows={3} value={form.mitigation} onChange={(e) => setForm({ ...form, mitigation: e.target.value })} className="form-control resize-none" placeholder="Describe specific, actionable mitigation steps..." />
          </div>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-[var(--border)]">
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button onClick={submit} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            Add Threat
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Comments panel ───────────────────────────────────────────────────────────

function CommentsPanel({ threatModelId }: { threatModelId: string }) {
  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [newComment, setNewComment] = useState("")
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    fetch(`/api/threat-models/${threatModelId}/comments`)
      .then((r) => r.json())
      .then((d) => setComments(d.comments || []))
      .finally(() => setLoading(false))
  }, [threatModelId])

  const postComment = async () => {
    if (!newComment.trim()) return
    setPosting(true)
    try {
      const res = await fetch(`/api/threat-models/${threatModelId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment.trim() }),
      })
      const data = await res.json()
      if (res.ok) {
        setComments((prev) => [...prev, data.comment])
        setNewComment("")
      }
    } finally {
      setPosting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          Comments ({comments.length})
        </CardTitle>
        <CardDescription>Team discussion and review notes</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-slate-400 text-sm py-4">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading comments...
          </div>
        ) : comments.length === 0 ? (
          <p className="text-sm text-slate-400 py-2">No comments yet. Be the first to leave a note.</p>
        ) : (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {comments.map((c) => (
              <div key={c.id} className="flex gap-3">
                <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 flex items-center justify-center text-xs font-semibold shrink-0">
                  {(c.user.name || c.user.email)[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-medium text-[var(--text-primary)]">{c.user.name || c.user.email}</span>
                    <span className="text-xs text-[var(--text-muted)]">{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{c.content}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* New comment input */}
        <div className="flex gap-2 pt-2 border-t">
          <textarea
            rows={2}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Add a comment..."
            onKeyDown={(e) => { if (e.key === "Enter" && e.metaKey) postComment() }}
            className="flex-1 rounded-md border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Button size="sm" onClick={postComment} disabled={posting || !newComment.trim()}>
            {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── PDF export helper — moved to @/lib/pdf-reports ─────────────────────────
// (exportDetailedPdf, exportExecutivePdf, exportTrendsPdf)

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ProjectDetailPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [rerunning, setRerunning] = useState(false)
  const [rerunError, setRerunError] = useState("")
  const [pdfError, setPdfError] = useState("")
  const [filterRisk, setFilterRisk] = useState<string>("ALL")
  const [filterStride, setFilterStride] = useState<string>("ALL")
  const [threatSearch, setThreatSearch] = useState("")
  const [activeTab, setActiveTab] = useState<"threats" | "overview" | "trends" | "comments" | "diagrams">("overview")
  const [watching, setWatching] = useState(false)
  const [watcherCount, setWatcherCount] = useState(0)
  const [watchLoading, setWatchLoading] = useState(false)
  const [trendData, setTrendData] = useState<TrendWeek[]>([])

  // Tagged diagrams for the current threat model
  type TaggedDiagram = {
    id: string; diagramType: string; title: string; mermaidCode: string
    notes: string | null; repoSlug: string; repoFullName: string | null
    branch: string; createdAt: string; createdBy: { name: string | null; email: string }
  }
  const [taggedDiagrams, setTaggedDiagrams] = useState<TaggedDiagram[]>([])
  const [taggedDiagramsLoading, setTaggedDiagramsLoading] = useState(false)

  // TM Checker history for this project
  type TmCheckRecord = {
    id: string; featureName: string; description: string; signals: string[]
    verdict: "REQUIRED" | "RECOMMENDED" | "NOT_REQUIRED"
    reasons: string[]; riskSignals: string[]; suggestedCategories: string[]
    createdAt: string; user?: { name: string | null; email: string }
  }
  const [projectChecks, setProjectChecks] = useState<TmCheckRecord[]>([])
  const [checksLoaded, setChecksLoaded] = useState(false)
  const [uploadingDiagram, setUploadingDiagram] = useState(false)
  const [diagramUrl, setDiagramUrl] = useState<string | undefined>()
  const [uploadingPrd, setUploadingPrd] = useState(false)
  const [prdUploadError, setPrdUploadError] = useState("")
  const [prdMeta, setPrdMeta] = useState<{ fileName: string; charCount: number; pages: number; sectionsFound: string[] } | null>(null)
  const [showAddThreat, setShowAddThreat] = useState(false)
  const [members, setMembers] = useState<Assignee[]>([])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [exportingPdf, setExportingPdf] = useState(false)
  // ?model=<id> opens a specific threat model (used when returning from the diagram editor)
  const [selectedModelId, setSelectedModelId] = useState<string | null>(() => searchParams.get("model"))
  const [globalRole, setGlobalRole] = useState<string | null>(null)
  const [deletingTmId, setDeletingTmId] = useState<string | null>(null)
  const [editingOverview, setEditingOverview] = useState(false)
  type OverviewDraft = {
    systemDescription: string
    techStack: string[]
    dataClassification: string[]
    userRoles: string[]
    externalDeps: string[]
    complianceReqs: string[]
    deploymentModel: Record<string, string>
  }
  const [overviewDraft, setOverviewDraft] = useState<OverviewDraft | null>(null)
  const [integrations, setIntegrations] = useState<Integration[]>([])
  const [savingIntegration, setSavingIntegration] = useState<string | null>(null)
  const [jiraForm, setJiraForm] = useState({ jiraUrl: "", projectKey: "", email: "", apiToken: "" })
  const [slackForm, setSlackForm] = useState({ webhookUrl: "" })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const prdInputRef = useRef<HTMLInputElement>(null)

  const analysisError = searchParams.get("analysisError")

  const loadProject = useCallback(() => {
    return fetch(`/api/projects/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        setProject(d.project || null)
        const completedTm = d.project?.threatModels?.find((m: ThreatModel) => m.analysisStatus === "COMPLETED") ?? d.project?.threatModels?.[0]
        if (completedTm?.architectureDiagram) {
          setDiagramUrl(completedTm.architectureDiagram)
        }
        const tm = completedTm
        if (tm?.prdFileName) {
          setPrdMeta({ fileName: tm.prdFileName, charCount: tm.prdContent?.length ?? 0, pages: 0, sectionsFound: [] })
        }
      })
  }, [params.id])

  useEffect(() => {
    // Recover any stuck analysis records first
    fetch("/api/threat-models/recover-stuck", { method: "POST" }).catch(() => {})

    loadProject().finally(() => setLoading(false))

    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setGlobalRole(d.globalRole ?? null))
      .catch(() => {})

    fetch(`/api/projects/${params.id}/watch`)
      .then((r) => r.json())
      .then((d) => { setWatching(d.watching); setWatcherCount(d.watcherCount) })
      .catch(() => {})

    fetch(`/api/projects/${params.id}/members`)
      .then((r) => r.json())
      .then((d) => setMembers(d.members || []))
      .catch(() => {})

    fetch(`/api/projects/${params.id}/integrations`)
      .then((r) => r.json())
      .then((d) => {
        setIntegrations(d.integrations || [])
        const jira = (d.integrations || []).find((i: Integration) => i.type === "JIRA")
        const slack = (d.integrations || []).find((i: Integration) => i.type === "SLACK")
        if (jira?.settings) setJiraForm({ jiraUrl: jira.settings.jiraUrl || "", projectKey: jira.settings.projectKey || "", email: jira.settings.email || "", apiToken: jira.settings.apiToken || "" })
        if (slack?.settings) setSlackForm({ webhookUrl: slack.settings.webhookUrl || "" })
      })
      .catch(() => {})
  }, [params.id, loadProject])

  const handleMitigationUpdate = async (threatId: string, status: string) => {
    await fetch(`/api/threat-models/threats/${threatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mitigationStatus: status }),
    })
    setProject((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        threatModels: prev.threatModels.map((tm) => ({
          ...tm,
          threats: tm.threats.map((t) => t.id === threatId ? { ...t, mitigationStatus: status } : t),
        })),
      }
    })
  }

  const handleAssign = async (threatId: string, assigneeId: string | null) => {
    await fetch(`/api/threat-models/threats/${threatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assigneeId }),
    })
    const assignee = assigneeId ? members.find((m) => m.id === assigneeId) ?? null : null
    setProject((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        threatModels: prev.threatModels.map((tm) => ({
          ...tm,
          threats: tm.threats.map((t) => t.id === threatId ? { ...t, assignee } : t),
        })),
      }
    })
  }

  const handleDeleteThreat = async (threatId: string) => {
    if (!confirm("Delete this manual threat?")) return
    await fetch(`/api/threat-models/threats/${threatId}`, { method: "DELETE" })
    setProject((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        threatModels: prev.threatModels.map((tm) => ({
          ...tm,
          threats: tm.threats.filter((t) => t.id !== threatId),
        })),
      }
    })
  }

  const handleDeleteThreatModel = async (tmId: string, tmName: string) => {
    if (!confirm(`Delete threat model "${tmName}"? This will permanently remove all threats and comments associated with it.`)) return
    setDeletingTmId(tmId)
    try {
      const res = await fetch(`/api/threat-models/${tmId}`, { method: "DELETE" })
      if (!res.ok) {
        const d = await res.json()
        alert(d.error || "Delete failed")
        return
      }
      setProject((prev) => {
        if (!prev) return prev
        return { ...prev, threatModels: prev.threatModels.filter((tm) => tm.id !== tmId) }
      })
      if (selectedModelId === tmId) {
        setSelectedModelId(null)
        setEditingOverview(false)
        setOverviewDraft(null)
      }
    } finally {
      setDeletingTmId(null)
    }
  }

  const handleRerun = async () => {
    if (!project) return
    const threatModelId = project.threatModels[0]?.id
    if (!threatModelId) return
    setRerunning(true)
    setRerunError("")
    try {
      const res = await fetch(`/api/threat-models/${threatModelId}/rerun`, { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Re-run failed")
      await loadProject()
    } catch (err) {
      setRerunError(err instanceof Error ? err.message : "Re-run failed")
    } finally {
      setRerunning(false)
    }
  }

  const handleSaveAndRerun = async () => {
    if (!project || !overviewDraft) return
    const completedTm = project.threatModels.find((tm) => tm.analysisStatus === "COMPLETED") ?? project.threatModels[0]
    const model = selectedModelId
      ? (project.threatModels.find((tm) => tm.id === selectedModelId) ?? completedTm)
      : completedTm
    if (!model) return
    setRerunning(true)
    setRerunError("")
    try {
      const res = await fetch(`/api/threat-models/${model.id}/rerun`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(overviewDraft),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Re-run failed")
      setEditingOverview(false)
      setOverviewDraft(null)
      await loadProject()
    } catch (err) {
      setRerunError(err instanceof Error ? err.message : "Re-run failed")
    } finally {
      setRerunning(false)
    }
  }

  const handleToggleWatch = async () => {
    setWatchLoading(true)
    try {
      const res = await fetch(`/api/projects/${params.id}/watch`, { method: "POST" })
      const data = await res.json()
      setWatching(data.watching)
      setWatcherCount(data.watcherCount)
    } finally {
      setWatchLoading(false)
    }
  }

  const handleTrendsTab = () => {
    setActiveTab("trends")
    if (trendData.length === 0) {
      fetch(`/api/projects/${params.id}/trends`)
        .then((r) => r.json())
        .then((d) => setTrendData(d.weeks || []))
        .catch(() => {})
    }
  }

  const handleDiagramsTab = (threatModelId: string) => {
    setActiveTab("diagrams")
    setTaggedDiagramsLoading(true)
    fetch(`/api/diagrams?threatModelId=${encodeURIComponent(threatModelId)}`)
      .then((r) => r.json())
      .then((d) => setTaggedDiagrams(d.diagrams ?? []))
      .catch(() => setTaggedDiagrams([]))
      .finally(() => setTaggedDiagramsLoading(false))
  }

  const handleDiagramUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !project?.threatModels?.[0]?.id) return
    setUploadingDiagram(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch(`/api/threat-models/${project.threatModels[0].id}/upload-diagram`, { method: "POST", body: fd })
      const data = await res.json()
      if (res.ok) setDiagramUrl(data.url)
    } finally {
      setUploadingDiagram(false)
    }
  }

  const handlePrdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !project?.threatModels?.[0]?.id) return
    setUploadingPrd(true)
    setPrdUploadError("")
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch(`/api/threat-models/${project.threatModels[0].id}/upload-prd`, { method: "POST", body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Upload failed")
      setPrdMeta({ fileName: data.fileName, charCount: data.charCount, pages: data.pages, sectionsFound: data.sectionsFound })
    } catch (err) {
      setPrdUploadError(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setUploadingPrd(false)
    }
  }

  const handleExportPdf = async (type: "detailed" | "executive" | "trends") => {
    if (!project) return
    setExportingPdf(true)
    setPdfError("")
    try {
      if (type === "detailed") {
        const { exportDetailedPdf } = await import("@/lib/pdf-reports")
        await exportDetailedPdf(project)
      } else if (type === "executive") {
        const { exportExecutivePdf } = await import("@/lib/pdf-reports")
        await exportExecutivePdf(project)
      } else {
        const { exportTrendsPdf } = await import("@/lib/pdf-reports")
        let trends = trendData
        if (trends.length === 0) {
          try {
            const res = await fetch(`/api/projects/${project.id}/trends`)
            const d = await res.json()
            trends = d.weeks || []
            setTrendData(trends)
          } catch { /* use empty */ }
        }
        await exportTrendsPdf(project, trends)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "PDF generation failed"
      setPdfError(`PDF export error: ${msg}`)
    } finally {
      setExportingPdf(false)
    }
  }

  const handleJiraPush = async (threatId: string) => {
    const res = await fetch(`/api/threat-models/threats/${threatId}/push-jira`, { method: "POST" })
    const data = await res.json()
    if (res.ok) {
      setProject((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          threatModels: prev.threatModels.map((tm) => ({
            ...tm,
            threats: tm.threats.map((t) =>
              t.id === threatId ? { ...t, jiraIssueKey: data.jiraIssueKey, jiraIssueUrl: data.jiraIssueUrl } : t
            ),
          })),
        }
      })
    } else {
      alert(data.error || "Failed to push to Jira")
    }
  }

  const handleSaveIntegration = async (type: "JIRA" | "SLACK") => {
    setSavingIntegration(type)
    try {
      const settings = type === "JIRA" ? jiraForm : slackForm
      const res = await fetch(`/api/projects/${params.id}/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, enabled: true, settings }),
      })
      const data = await res.json()
      if (res.ok) {
        setIntegrations((prev) => {
          const exists = prev.find((i) => i.type === type)
          if (exists) return prev.map((i) => i.type === type ? data.integration : i)
          return [...prev, data.integration]
        })
      } else {
        alert(data.error || "Failed to save")
      }
    } finally {
      setSavingIntegration(null)
    }
  }

  const handleToggleIntegration = async (type: "JIRA" | "SLACK", enabled: boolean) => {
    const res = await fetch(`/api/projects/${params.id}/integrations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, enabled }),
    })
    const data = await res.json()
    if (res.ok) {
      setIntegrations((prev) => prev.map((i) => i.type === type ? data.integration : i))
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="text-center py-24">
        <p className="text-slate-500">Project not found.</p>
        <Link href="/dashboard/projects" className="text-blue-600 text-sm mt-2 inline-block">Back to Projects</Link>
      </div>
    )
  }

  // Pick: selected model → most-recent COMPLETED → first model (may be ANALYZING/FAILED)
  const latestCompletedModel = project.threatModels.find((tm) => tm.analysisStatus === "COMPLETED") ?? project.threatModels[0]
  const latestModel = selectedModelId
    ? (project.threatModels.find((tm) => tm.id === selectedModelId) ?? latestCompletedModel)
    : latestCompletedModel
  const threats = latestModel?.threats || []

  const jiraIntegration = integrations.find((i) => i.type === "JIRA")
  const jiraEnabled = !!(jiraIntegration?.enabled && jiraIntegration.settings?.apiToken)

  const riskCounts = {
    CRITICAL: threats.filter((t) => t.riskLevel === "CRITICAL").length,
    HIGH: threats.filter((t) => t.riskLevel === "HIGH").length,
    MEDIUM: threats.filter((t) => t.riskLevel === "MEDIUM").length,
    LOW: threats.filter((t) => t.riskLevel === "LOW").length,
  }

  const openThreats = threats.filter((t) => t.mitigationStatus === "OPEN").length
  const resolvedThreats = threats.filter((t) => t.mitigationStatus === "RESOLVED").length

  const filteredThreats = threats.filter((t) => {
    const riskOk = filterRisk === "ALL" || t.riskLevel === filterRisk
    const strideOk = filterStride === "ALL" || t.strideCategory === filterStride
    const searchOk = !threatSearch || t.title.toLowerCase().includes(threatSearch.toLowerCase()) || t.affectedComponent.toLowerCase().includes(threatSearch.toLowerCase()) || t.description.toLowerCase().includes(threatSearch.toLowerCase())
    return riskOk && strideOk && searchOk
  })

  const visibleThreats = filteredThreats.slice(0, visibleCount)

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div>
        <button onClick={() => router.push("/dashboard/projects")} className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Projects
        </button>
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-3xl font-bold">{project.name}</h2>
            <p className="text-slate-500 mt-1">{project.description}</p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-slate-500">
              {project.owner && (
                <span>Owner: <span className="font-medium text-slate-700">{project.owner.name || project.owner.email}</span></span>
              )}
              {!project.owner && project.creator && (
                <span>Owner: <span className="font-medium text-slate-700">{project.creator.name || project.creator.email}</span></span>
              )}
              {project.tags?.map((tag) => (
                <span key={tag} className="inline-flex items-center rounded-full bg-purple-50 text-purple-700 px-2.5 py-0.5 text-xs font-medium">#{tag}</span>
              ))}
              {!selectedModelId && (
                <button onClick={handleToggleWatch} disabled={watchLoading} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium transition-colors hover:bg-slate-100">
                  {watching ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {watching ? "Unwatch" : "Watch"} · {watcherCount}
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!selectedModelId && (
              <Link href={`/dashboard/projects/${project.id}/threat-models/new`}>
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  New Threat Model
                </Button>
              </Link>
            )}
            {selectedModelId && latestModel && (
              <>
                <Link href={`/dashboard/projects/${project.id}/threat-models/${latestModel.id}/dfd`}>
                  <Button variant="outline" size="sm">
                    <Network className="mr-2 h-4 w-4" />
                    {latestModel.dfdConfirmedAt ? "Data-flow diagram" : "Review data-flow diagram"}
                  </Button>
                </Link>
                <Button variant="outline" size="sm" onClick={handleRerun} disabled={rerunning}>
                  {rerunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  {rerunning ? "Analysing…" : "Re-run Analysis"}
                </Button>
                {threats.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" disabled={exportingPdf}>
                        {exportingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                        PDF
                        <ChevronDown className="ml-1 h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuLabel className="text-xs text-slate-500 uppercase tracking-wide">Export PDF</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="cursor-pointer" onSelect={() => handleExportPdf("detailed")}>
                        <FileText className="h-4 w-4 text-slate-500 shrink-0" />
                        <div className="pointer-events-none">
                          <p className="font-medium">Detailed Report</p>
                          <p className="text-xs text-slate-400">Full threat table with all findings</p>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="cursor-pointer" onSelect={() => handleExportPdf("executive")}>
                        <Shield className="h-4 w-4 text-blue-500 shrink-0" />
                        <div className="pointer-events-none">
                          <p className="font-medium">Executive Report</p>
                          <p className="text-xs text-slate-400">Summary for senior management</p>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem className="cursor-pointer" onSelect={() => handleExportPdf("trends")}>
                        <History className="h-4 w-4 text-green-500 shrink-0" />
                        <div className="pointer-events-none">
                          <p className="font-medium">Trends Report</p>
                          <p className="text-xs text-slate-400">Weekly trend analysis &amp; history</p>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <a href={`/api/projects/${project.id}/export?format=csv`} download>
                  <Button variant="outline" size="sm"><Download className="mr-2 h-4 w-4" />CSV</Button>
                </a>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Download className="mr-2 h-4 w-4" />
                      Export
                      <ChevronDown className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72">
                    <DropdownMenuLabel>For coding agents</DropdownMenuLabel>
                    {[
                      { f: "agents", label: "AGENTS.md", hint: "Codex and other agents" },
                      { f: "claude", label: "CLAUDE.md", hint: "Claude Code" },
                      { f: "cursor", label: "Cursor rule", hint: ".cursor/rules/*.mdc" },
                      { f: "copilot", label: "Copilot instructions", hint: ".github/copilot-instructions.md" },
                    ].map((x) => (
                      <DropdownMenuItem key={x.f} asChild className="cursor-pointer">
                        <a href={`/api/threat-models/${latestModel.id}/export?format=${x.f}`} download>
                          <div>
                            <p className="font-medium">{x.label}</p>
                            <p className="text-xs text-slate-400">{x.hint} — open mitigations as coding rules</p>
                          </div>
                        </a>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <a href={`/api/threat-models/${latestModel.id}/export?format=json`} download>
                        <div>
                          <p className="font-medium">Threat model JSON</p>
                          <p className="text-xs text-slate-400">Diagram, threats, CWE/CAPEC and compliance mapping</p>
                        </div>
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <a href={`/api/projects/${project.id}/export?format=json`} download>
                        <div>
                          <p className="font-medium">Project JSON (legacy)</p>
                          <p className="text-xs text-slate-400">Previous export format</p>
                        </div>
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>
      </div>

      {(analysisError || rerunError) && (
        <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-700 flex items-center justify-between gap-4">
          <span><AlertTriangle className="inline h-4 w-4 mr-2" />{rerunError || "AI analysis could not be completed. Check your API key configuration."}</span>
          {latestModel && (
            <Button size="sm" variant="outline" onClick={handleRerun} disabled={rerunning}>
              {rerunning ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-2 h-3 w-3" />}
              Retry
            </Button>
          )}
        </div>
      )}

      {pdfError && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-center justify-between gap-4">
          <span><AlertTriangle className="inline h-4 w-4 mr-2" />{pdfError}</span>
          <button className="text-red-400 hover:text-red-600" onClick={() => setPdfError("")}>✕</button>
        </div>
      )}

      {/* ── LIST VIEW: no model selected ── */}
      {!selectedModelId && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">Select a threat model to view its details, or run a new analysis.</p>
          {project.threatModels.length === 0 ? (
            <Card>
              <CardContent className="py-16 text-center text-slate-400">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p className="text-base font-medium text-slate-500 mb-1">No threat analyses yet</p>
                <p className="text-sm mb-4">Run your first STRIDE analysis to identify security threats.</p>
                <Link href={`/dashboard/projects/${project.id}/threat-models/new`}>
                  <Button><Plus className="mr-2 h-4 w-4" />Run First Analysis</Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {project.threatModels.map((tm, i) => {
                const threatCount = tm.threats?.length ?? 0
                const critical = tm.threats?.filter((t: { riskLevel: string }) => t.riskLevel === "CRITICAL").length ?? 0
                const high = tm.threats?.filter((t: { riskLevel: string }) => t.riskLevel === "HIGH").length ?? 0
                const medium = tm.threats?.filter((t: { riskLevel: string }) => t.riskLevel === "MEDIUM").length ?? 0
                const isLatestCompleted = latestCompletedModel?.id === tm.id
                return (
                  <Card
                    key={tm.id}
                    className={`cursor-pointer transition-colors hover:border-blue-300 hover:shadow-sm ${i === 0 ? "border-slate-200" : ""}`}
                    onClick={() => {
                      setSelectedModelId(tm.id)
                      setEditingOverview(false)
                      setOverviewDraft(null)
                      setActiveTab("overview")
                    }}
                  >
                     <CardContent className="py-4 flex items-center justify-between gap-4">
                       <div className="flex items-center gap-3">
                         <div>
                           <p className="font-semibold text-sm">{(tm as { name?: string }).name || "Threat Model"}</p>
                           <p className="text-xs text-slate-500 mt-0.5">
                             {new Date(tm.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                             {(tm as { systemDescription?: string }).systemDescription && (
                               <span className="ml-2 text-slate-400 hidden sm:inline">· {(tm as { systemDescription: string }).systemDescription.slice(0, 60)}{(tm as { systemDescription: string }).systemDescription.length > 60 ? "…" : ""}</span>
                             )}
                           </p>
                         </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {tm.analysisStatus === "ANALYZING" && (
                          <span className="text-xs text-blue-600 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />Analysing…</span>
                        )}
                        {tm.analysisStatus === "FAILED" && (
                          <span className="text-xs text-red-500 font-medium">Failed</span>
                        )}
                        {tm.analysisStatus === "COMPLETED" && (
                          <div className="flex gap-1.5 text-xs">
                            {critical > 0 && <span className="rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 px-2 py-0.5">{critical} critical</span>}
                            {high > 0 && <span className="rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300 px-2 py-0.5">{high} high</span>}
                            {medium > 0 && <span className="rounded-full bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300 px-2 py-0.5">{medium} medium</span>}
                            <span className="rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] px-2 py-0.5">{threatCount} total</span>
                          </div>
                        )}
                        {isLatestCompleted && <span className="text-xs bg-blue-600 text-white rounded-full px-2 py-0.5">Latest</span>}
                        {globalRole === "ADMIN" && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDeleteThreatModel(tm.id, (tm as { name?: string }).name || "Threat Model") }}
                            disabled={deletingTmId === tm.id}
                            className="ml-1 p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                            title="Delete threat model"
                          >
                            {deletingTmId === tm.id
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              : <Trash2 className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
          <ProjectRepositories
            projectId={project.id}
            threatModels={project.threatModels.map((tm) => ({ id: tm.id, name: tm.name || `v${tm.version}` }))}
          />
        </div>
      )}

      {/* ── DETAIL VIEW: model selected ── */}
      {selectedModelId && latestModel && (
        <div className="space-y-4">
          {/* Back breadcrumb */}
          <button
            onClick={() => { setSelectedModelId(null); setEditingOverview(false); setOverviewDraft(null) }}
            className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            All Analyses
            <span className="text-slate-400">·</span>
            <span className="font-medium text-slate-700">{(latestModel as { name?: string }).name || `v${latestModel.version}`}</span>
          </button>

          {/* Architecture drift */}
          {latestModel.staleSince && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-medium">
                <AlertTriangle className="mr-1.5 inline h-4 w-4" />
                The architecture changed after this threat model was made
                {latestModel.driftSummary?.repo ? ` (${latestModel.driftSummary.repo})` : ""}.
              </p>
              {!!latestModel.driftSummary?.lines?.length && (
                <ul className="mt-1 list-disc pl-6">
                  {latestModel.driftSummary.lines.slice(0, 6).map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
              <Link href={`/dashboard/projects/${project.id}/threat-models/${latestModel.id}/dfd`} className="mt-2 inline-block font-medium underline">
                Update the data-flow diagram and re-run the analysis
              </Link>
            </div>
          )}

          {/* Risk summary cards */}
          {threats.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((risk) => (
                <Card key={risk} className={`cursor-pointer border-2 transition-colors ${filterRisk === risk ? "border-blue-500" : "border-transparent"}`} onClick={() => { setFilterRisk(filterRisk === risk ? "ALL" : risk); setActiveTab("threats") }}>
                  <CardContent className="pt-4">
                    <div className={`text-2xl font-bold ${risk === "CRITICAL" ? "text-red-600" : risk === "HIGH" ? "text-orange-600" : risk === "MEDIUM" ? "text-yellow-600" : "text-green-600"}`}>{riskCounts[risk]}</div>
                    <p className="text-sm text-slate-500">{risk}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* AI Summary */}
          {latestModel.strideAnalysis?.summary && (
            <Card className="bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Shield className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Security Assessment
                  {typeof latestModel.riskScore === "number" && (
                    <span
                      className={`ml-auto text-xs font-semibold rounded-full px-2 py-0.5 ${
                        latestModel.riskScore >= 60
                          ? "bg-red-100 text-red-700"
                          : latestModel.riskScore >= 30
                            ? "bg-orange-100 text-orange-700"
                            : "bg-green-100 text-green-700"
                      }`}
                      title="Overall risk from open and in-progress threats (0–100)"
                    >
                      System risk {latestModel.riskScore}/100
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-[var(--text-secondary)]">{latestModel.strideAnalysis.summary}</p>
              </CardContent>
            </Card>
          )}

          {/* Tabs */}
          <div className="flex flex-wrap border-b border-[var(--border)] gap-x-4 gap-y-1">
            {(["threats", "overview", "trends", "comments", "diagrams"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  if (tab === "trends") handleTrendsTab()
                  else if (tab === "diagrams") handleDiagramsTab(latestModel.id)
                  else setActiveTab(tab)
                }}
                className={`pb-2 text-sm font-medium capitalize transition-colors whitespace-nowrap ${activeTab === tab ? "border-b-2 border-blue-600 text-blue-600" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
              >
                {tab === "threats"  ? `Threats (${threats.length})` :
                 tab === "comments" ? `Comments (${latestModel._count?.comments ?? 0})` :
                 tab === "overview" ? "System Overview" :
                 tab === "diagrams" ? "Diagrams" :
                 "Trends"}
              </button>
            ))}
          </div>

          {/* ── Threats tab ── */}
          {activeTab === "threats" && (
            <div className="space-y-4">
              {threats.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center text-slate-500">
                    {latestModel.analysisStatus === "ANALYZING" ? (
                      <div className="flex flex-col items-center gap-3">
                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
                        <p>AI analysis in progress...</p>
                      </div>
                    ) : latestModel.analysisStatus === "FAILED" ? (
                      <div className="flex flex-col items-center gap-3">
                        <AlertTriangle className="h-10 w-10 text-yellow-400" />
                        <p>Analysis failed. Check your AI API key configuration.</p>
                        <Button size="sm" onClick={handleRerun} disabled={rerunning}>
                          {rerunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                          {rerunning ? "Analysing…" : "Re-run Analysis"}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <Shield className="h-10 w-10 opacity-20" />
                        <p>No threats found in this analysis.</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <>
                  {/* Toolbar */}
                  <div className="flex flex-wrap gap-3 items-center">
                    <Input
                      placeholder="Search threats..."
                      value={threatSearch}
                      onChange={(e) => { setThreatSearch(e.target.value); setVisibleCount(PAGE_SIZE) }}
                      className="w-48 h-8 text-sm"
                    />
                    <div className="flex gap-1.5">
                      {["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map((r) => (
                        <button key={r} onClick={() => { setFilterRisk(r); setVisibleCount(PAGE_SIZE) }}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${filterRisk === r ? "bg-blue-600 text-white border-blue-600" : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border)] hover:border-blue-400"}`}>
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      {["ALL", ...STRIDE_CATEGORIES].map((s) => (
                        <button key={s} onClick={() => { setFilterStride(s); setVisibleCount(PAGE_SIZE) }}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors border ${filterStride === s ? "bg-slate-700 text-white border-slate-700 dark:bg-slate-300 dark:text-slate-900 dark:border-slate-300" : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-muted)]"}`}>
                          {s === "ALL" ? "ALL" : s.replace(/_/g, " ").substring(0, 4)}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-slate-400 ml-auto">{filteredThreats.length} of {threats.length} · {openThreats} open · {resolvedThreats} resolved</span>
                    <Button size="sm" variant="outline" onClick={() => setShowAddThreat(true)}>
                      <Plus className="mr-1 h-4 w-4" /> Add Threat
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {visibleThreats.map((t) => (
                      <ThreatRow key={t.id} threat={t} members={members} jiraEnabled={jiraEnabled} onUpdate={handleMitigationUpdate} onDelete={handleDeleteThreat} onAssign={handleAssign} onJiraPush={handleJiraPush} />
                    ))}
                  </div>
                  {filteredThreats.length > visibleCount && (
                    <div className="text-center pt-2">
                      <Button variant="outline" size="sm" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
                        Load more ({filteredThreats.length - visibleCount} remaining)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── Overview tab ── */}
          {activeTab === "overview" && (() => {
            const isEditing = editingOverview
            const draft = overviewDraft ?? {
              systemDescription: latestModel.systemDescription ?? "",
              techStack: [...(latestModel.techStack ?? [])],
              dataClassification: [...(latestModel.dataClassification ?? [])],
              userRoles: [...(latestModel.userRoles ?? [])],
              externalDeps: [...(latestModel.externalDeps ?? [])],
              complianceReqs: [...(latestModel.complianceReqs ?? [])],
              deploymentModel: { ...(latestModel.deploymentModel ?? {}) },
            }

            function EditableTagList({ field, color }: { field: keyof Pick<typeof draft, "techStack"|"dataClassification"|"userRoles"|"externalDeps"|"complianceReqs">, color: string }) {
              const [inputVal, setInputVal] = useState("")
              const values = draft[field] as string[]
              const addTag = () => {
                const t = inputVal.trim()
                if (t && !values.includes(t)) {
                  setOverviewDraft({ ...draft, [field]: [...values, t] })
                  setInputVal("")
                }
              }
              const removeTag = (v: string) => setOverviewDraft({ ...draft, [field]: values.filter((x) => x !== v) })
              return (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {values.map((v) => (
                      <span key={v} className={`inline-flex items-center gap-1 rounded-full ${color} px-3 py-1 text-sm`}>
                        {v}
                        {isEditing && (
                          <button onClick={() => removeTag(v)} className="ml-0.5 hover:opacity-70">
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  {isEditing && (
                    <div className="flex gap-2">
                      <Input
                        placeholder="Add item, press Enter"
                        value={inputVal}
                        onChange={(e) => setInputVal(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag() } }}
                        className="h-8 text-sm"
                      />
                      <Button size="sm" variant="outline" onClick={addTag} type="button">Add</Button>
                    </div>
                  )}
                </div>
              )
            }

            const COMPLIANCE_OPTIONS = ["PCI-DSS", "HIPAA", "SOC 2", "ISO 27001", "GDPR", "CCPA", "NIST", "None"]
            const ENVIRONMENTS = ["Production", "Staging", "Development"]
            const HOSTING_OPTIONS = ["AWS", "GCP", "Azure", "On-Premises", "Hybrid", "Other"]

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">
                    {latestModel.name ? `Version: ${latestModel.name}` : `v${latestModel.version}`}
                    {latestModel.createdAt && ` · ${new Date(latestModel.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`}
                  </p>
                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => { setEditingOverview(false); setOverviewDraft(null) }} disabled={rerunning}>Cancel</Button>
                        <Button size="sm" onClick={handleSaveAndRerun} disabled={rerunning}>
                          {rerunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                          {rerunning ? "Analysing…" : "Save & Re-run Analysis"}
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => {
                        setOverviewDraft({
                          systemDescription: latestModel.systemDescription ?? "",
                          techStack: [...(latestModel.techStack ?? [])],
                          dataClassification: [...(latestModel.dataClassification ?? [])],
                          userRoles: [...(latestModel.userRoles ?? [])],
                          externalDeps: [...(latestModel.externalDeps ?? [])],
                          complianceReqs: [...(latestModel.complianceReqs ?? [])],
                          deploymentModel: { ...(latestModel.deploymentModel ?? {}) },
                        })
                        setEditingOverview(true)
                      }}>
                        Edit & Re-run
                      </Button>
                    )}
                  </div>
                </div>

                <Card>
                  <CardHeader><CardTitle className="text-base">System Description</CardTitle></CardHeader>
                  <CardContent>
                    {isEditing ? (
                      <textarea
                        className="w-full min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        value={draft.systemDescription}
                        onChange={(e) => setOverviewDraft({ ...draft, systemDescription: e.target.value })}
                      />
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {latestModel.systemDescription || <span className="text-slate-400 italic">No description provided.</span>}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2"><ImageIcon className="h-4 w-4" />Architecture Diagram</CardTitle>
                    <CardDescription>Upload a diagram to enhance AI threat detection</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {diagramUrl ? (
                      <div className="space-y-3">
                        <img src={diagramUrl} alt="Architecture diagram" className="max-w-full rounded-lg border" />
                        <p className="text-xs text-slate-500">Re-run analysis to include this diagram in threat detection.</p>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No architecture diagram uploaded yet.</p>
                    )}
                    <div>
                      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" className="hidden" onChange={handleDiagramUpload} />
                      <Button variant="outline" size="sm" disabled={uploadingDiagram} onClick={() => fileInputRef.current?.click()}>
                        {uploadingDiagram ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                        {uploadingDiagram ? "Uploading..." : "Upload Diagram"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" />PRD / Requirements Document</CardTitle>
                    <CardDescription>Upload a PRD PDF to give the AI requirement-level context for threat detection</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {prdMeta ? (
                      <div className="rounded-lg bg-green-50 border border-green-200 dark:bg-green-950/30 dark:border-green-800 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-sm font-medium text-green-700 dark:text-green-400">
                          <FileText className="h-4 w-4" />{prdMeta.fileName}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-green-600 dark:text-green-400">
                          {prdMeta.pages > 0 && <span>{prdMeta.pages} pages</span>}
                          <span>{prdMeta.charCount.toLocaleString()} chars extracted</span>
                        </div>
                        {prdMeta.sectionsFound.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {prdMeta.sectionsFound.map((s) => (
                              <span key={s} className="rounded-full bg-green-100 dark:bg-green-900/40 px-2 py-0.5 text-xs text-green-700 dark:text-green-300 capitalize">{s}</span>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-[var(--text-muted)] mt-1">Re-run analysis to incorporate this PRD into threat detection.</p>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No PRD uploaded yet.</p>
                    )}
                    {prdUploadError && <p className="text-sm text-red-600">{prdUploadError}</p>}
                    <div>
                      <input ref={prdInputRef} type="file" accept="application/pdf" className="hidden" onChange={handlePrdUpload} />
                      <Button variant="outline" size="sm" disabled={uploadingPrd} onClick={() => prdInputRef.current?.click()}>
                        {uploadingPrd ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                        {uploadingPrd ? "Extracting…" : prdMeta ? "Replace PRD" : "Upload PRD (PDF)"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader><CardTitle className="text-base">Tech Stack</CardTitle></CardHeader>
                    <CardContent><EditableTagList field="techStack" color="bg-[var(--bg-subtle)] text-[var(--text-primary)]" /></CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle className="text-base">Data Classification</CardTitle></CardHeader>
                    <CardContent>
                      {isEditing ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {["PII", "PHI", "Financial", "Credentials", "Intellectual Property", "Public Data"].map((opt) => (
                              <button key={opt} type="button"
                                onClick={() => {
                                  const cur = draft.dataClassification
                                  setOverviewDraft({ ...draft, dataClassification: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] })
                                }}
                                className={`rounded-full px-3 py-1 text-sm border transition-colors ${draft.dataClassification.includes(opt) ? "bg-red-100 text-red-700 border-red-300 dark:bg-red-900/40 dark:text-red-300" : "bg-slate-50 text-slate-500 border-slate-200 hover:border-red-300"}`}
                              >{opt}</button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {latestModel.dataClassification.map((d: string) => <span key={d} className="rounded-full bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300 px-3 py-1 text-sm">{d}</span>)}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle className="text-base">User Roles</CardTitle></CardHeader>
                    <CardContent><EditableTagList field="userRoles" color="bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" /></CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle className="text-base">Deployment</CardTitle></CardHeader>
                    <CardContent>
                      {isEditing ? (
                        <div className="space-y-3 text-sm">
                          <div className="flex items-center gap-3">
                            <Label className="w-24 shrink-0">Environment</Label>
                            <select className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                              value={draft.deploymentModel.environment ?? ""}
                              onChange={(e) => setOverviewDraft({ ...draft, deploymentModel: { ...draft.deploymentModel, environment: e.target.value } })}>
                              <option value="">—</option>
                              {ENVIRONMENTS.map((e) => <option key={e} value={e}>{e}</option>)}
                            </select>
                          </div>
                          <div className="flex items-center gap-3">
                            <Label className="w-24 shrink-0">Hosting</Label>
                            <select className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                              value={draft.deploymentModel.hosting ?? ""}
                              onChange={(e) => setOverviewDraft({ ...draft, deploymentModel: { ...draft.deploymentModel, hosting: e.target.value } })}>
                              <option value="">—</option>
                              {HOSTING_OPTIONS.map((h) => <option key={h} value={h}>{h}</option>)}
                            </select>
                          </div>
                          <div className="flex items-center gap-3">
                            <Label className="w-24 shrink-0">Region</Label>
                            <Input className="flex-1 h-8 text-sm" placeholder="e.g. us-east-1"
                              value={draft.deploymentModel.region ?? ""}
                              onChange={(e) => setOverviewDraft({ ...draft, deploymentModel: { ...draft.deploymentModel, region: e.target.value } })} />
                          </div>
                        </div>
                      ) : (
                        <dl className="space-y-1 text-sm">
                          {Object.entries(latestModel.deploymentModel || {}).map(([k, v]) => (
                            <div key={k} className="flex justify-between">
                              <dt className="text-slate-500 capitalize">{k}</dt>
                              <dd className="font-medium">{v as string}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle className="text-base">External Dependencies</CardTitle></CardHeader>
                    <CardContent><EditableTagList field="externalDeps" color="bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300" /></CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle className="text-base">Compliance Requirements</CardTitle></CardHeader>
                    <CardContent>
                      {isEditing ? (
                        <div className="flex flex-wrap gap-2">
                          {COMPLIANCE_OPTIONS.map((opt) => (
                            <button key={opt} type="button"
                              onClick={() => {
                                const cur = draft.complianceReqs
                                setOverviewDraft({ ...draft, complianceReqs: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] })
                              }}
                              className={`rounded-full px-3 py-1 text-sm border transition-colors ${draft.complianceReqs.includes(opt) ? "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900/40 dark:text-purple-300" : "bg-slate-50 text-slate-500 border-slate-200 hover:border-purple-300"}`}
                            >{opt}</button>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {(latestModel.complianceReqs ?? []).map((c: string) => <span key={c} className="rounded-full bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 px-3 py-1 text-sm">{c}</span>)}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )
          })()}

          {/* ── Trends tab ── */}
          {activeTab === "trends" && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Vulnerability Trends (Last 8 Weeks)</CardTitle>
                  <CardDescription>Weekly vulnerability counts by severity</CardDescription>
                </CardHeader>
                <CardContent>
                  {trendData.length === 0 ? (
                    <div className="flex items-center justify-center py-12 text-slate-400">
                      <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading...
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <AreaChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="week" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="CRITICAL" stackId="1" stroke="#ef4444" fill="#ef4444" fillOpacity={0.7} />
                        <Area type="monotone" dataKey="HIGH" stackId="1" stroke="#f97316" fill="#f97316" fillOpacity={0.7} />
                        <Area type="monotone" dataKey="MEDIUM" stackId="1" stroke="#eab308" fill="#eab308" fillOpacity={0.7} />
                        <Area type="monotone" dataKey="LOW" stackId="1" stroke="#22c55e" fill="#22c55e" fillOpacity={0.7} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ── Comments tab ── */}
          {activeTab === "comments" && (
            <CommentsPanel threatModelId={latestModel.id} />
          )}

          {/* ── Diagrams tab ── */}
          {activeTab === "diagrams" && (
            <div className="space-y-4">
              {taggedDiagramsLoading ? (
                <div className="flex items-center gap-2 py-12 justify-center text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="text-sm">Loading diagrams…</span>
                </div>
              ) : taggedDiagrams.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-16 text-center text-slate-400">
                    <div className="h-12 w-12 mx-auto mb-3 rounded-full bg-slate-100 flex items-center justify-center">
                      <ExternalLink className="h-5 w-5 opacity-40" />
                    </div>
                    <p className="font-medium text-slate-500 mb-1">No diagrams tagged to this threat model</p>
                    <p className="text-sm mb-4">
                      Generate a diagram in the Diagram Generator and tag it to this threat model.
                    </p>
                    <Link href="/dashboard/diagrams">
                      <Button size="sm" variant="outline">Go to Diagram Generator</Button>
                    </Link>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">{taggedDiagrams.length} diagram{taggedDiagrams.length !== 1 ? "s" : ""} tagged to this threat model</p>
                    <Link href="/dashboard/diagrams">
                      <Button size="sm" variant="outline" className="text-xs">
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                        Diagram Generator
                      </Button>
                    </Link>
                  </div>
                  <div className="space-y-3">
                    {taggedDiagrams.map((d) => (
                      <Card key={d.id}>
                        <CardHeader className="pb-2 pt-4 px-4">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <CardTitle className="text-sm font-semibold">{d.title}</CardTitle>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {d.diagramType}
                                {" · "}
                                {d.repoFullName ?? d.repoSlug}
                                {" · "}
                                {new Date(d.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                {d.createdBy?.name && <span className="ml-1">by {d.createdBy.name}</span>}
                              </p>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="px-4 pb-4 space-y-3">
                          {d.notes && (
                            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded px-3 py-2">{d.notes}</p>
                          )}
                          <details className="group">
                            <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 select-none list-none flex items-center gap-1">
                              <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                              View Mermaid code
                            </summary>
                            <pre className="mt-2 rounded-md bg-slate-900 text-slate-100 p-4 text-xs overflow-auto max-h-72 whitespace-pre leading-relaxed font-mono">
                              {d.mermaidCode}
                            </pre>
                          </details>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      )}


      {showAddThreat && latestModel && (        <AddThreatModal
          threatModelId={latestModel.id}
          onClose={() => setShowAddThreat(false)}
          onAdded={(threat) => {
            setProject((prev) => {
              if (!prev) return prev
              return {
                ...prev,
                threatModels: prev.threatModels.map((tm, i) =>
                  i === 0 ? { ...tm, threats: [...tm.threats, threat] } : tm
                ),
              }
            })
          }}
        />
      )}
    </div>
  )
}
