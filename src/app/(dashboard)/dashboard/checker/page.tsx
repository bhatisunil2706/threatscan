"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Clock,
} from "lucide-react"
import Link from "next/link"

// ─── Constants ───────────────────────────────────────────────────────────────

const SIGNALS = [
  { key: "handles_pii", label: "Handles user personal data (PII / PHI)" },
  { key: "processes_payments", label: "Processes payments or financial data" },
  { key: "auth_changes", label: "Adds or modifies authentication / authorization logic" },
  { key: "new_api_endpoint", label: "Exposes a new API endpoint (internal or external)" },
  { key: "new_third_party", label: "Integrates a new third-party service" },
  { key: "file_uploads", label: "Handles file uploads or user-generated content" },
  { key: "data_retention", label: "Changes data retention, deletion, or audit logging" },
  { key: "privileged_context", label: "Runs in a privileged / admin context or background job" },
  { key: "crypto_changes", label: "Changes cryptographic operations or key handling" },
  { key: "new_env_secrets", label: "Adds new environment secrets or configuration" },
]

type CheckVerdict = "REQUIRED" | "RECOMMENDED" | "NOT_REQUIRED"

type TmCheck = {
  id: string
  featureName: string
  description: string
  signals: string[]
  verdict: CheckVerdict
  reasons: string[]
  riskSignals: string[]
  suggestedCategories: string[]
  createdAt: string
  user?: { name: string | null; email: string }
  projectId?: string | null
}

type Project = { id: string; name: string }

// ─── Verdict badge ────────────────────────────────────────────────────────────

function VerdictBadge({ verdict }: { verdict: CheckVerdict }) {
  if (verdict === "REQUIRED") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-red-100 text-red-700 border border-red-200">
        <ShieldAlert className="h-4 w-4" />
        Threat Model Required
      </span>
    )
  }
  if (verdict === "RECOMMENDED") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-amber-100 text-amber-700 border border-amber-200">
        <ShieldCheck className="h-4 w-4" />
        Threat Model Recommended
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-700 border border-green-200">
      <ShieldOff className="h-4 w-4" />
      Not Required
    </span>
  )
}

// ─── History card ─────────────────────────────────────────────────────────────

function CheckHistoryCard({ check }: { check: TmCheck }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <Card className="border border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{check.featureName}</CardTitle>
            <CardDescription className="mt-1 flex items-center gap-2 text-xs">
              <Clock className="h-3 w-3" />
              {new Date(check.createdAt).toLocaleDateString("en-US", {
                year: "numeric", month: "short", day: "numeric",
              })}
              {check.user && <span>· {check.user.name ?? check.user.email}</span>}
            </CardDescription>
          </div>
          <VerdictBadge verdict={check.verdict} />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-sm text-slate-600 line-clamp-2">{check.description}</p>
        {check.riskSignals.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {check.riskSignals.map((s) => (
              <span key={s} className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                {s}
              </span>
            ))}
          </div>
        )}
        <button
          className="mt-3 text-xs text-blue-600 flex items-center gap-1 hover:underline"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {expanded ? "Hide details" : "Show details"}
        </button>
        {expanded && (
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Reasons</p>
              <ul className="space-y-1">
                {check.reasons.map((r, i) => (
                  <li key={i} className="text-sm text-slate-700 flex gap-2">
                    <span className="text-slate-400 shrink-0">•</span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>
            {check.suggestedCategories.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
                  Suggested STRIDE Focus
                </p>
                <div className="flex flex-wrap gap-1">
                  {check.suggestedCategories.map((c) => (
                    <span key={c} className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function CheckerPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [featureName, setFeatureName] = useState("")
  const [description, setDescription] = useState("")
  const [selectedSignals, setSelectedSignals] = useState<string[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>("")
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<TmCheck | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<TmCheck[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects(d.projects || []))
      .catch(() => {})

    fetch("/api/checker")
      .then((r) => r.json())
      .then((d) => setHistory(d.checks || []))
      .finally(() => setLoadingHistory(false))
  }, [])

  const toggleSignal = (key: string) => {
    setSelectedSignals((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!featureName.trim() || !description.trim()) return
    setRunning(true)
    setResult(null)
    setError(null)

    try {
      const res = await fetch("/api/checker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          featureName: featureName.trim(),
          description: description.trim(),
          signals: selectedSignals,
          projectId: selectedProjectId || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? "Something went wrong")
        return
      }
      setResult(data.check)
      setHistory((prev) => [data.check, ...prev])
    } catch {
      setError("Network error — please try again")
    } finally {
      setRunning(false)
    }
  }

  const canSubmit = featureName.trim().length > 0 && description.trim().length >= 10 && !running

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Threat Model Checker</h1>
        <p className="mt-1 text-slate-500 text-sm">
          Not sure if your feature needs a threat model? Describe it here and get an AI-powered recommendation
          before investing in a full STRIDE analysis.
        </p>
      </div>

      {/* Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Describe your feature</CardTitle>
          <CardDescription>
            The more detail you provide, the more accurate the verdict will be.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Feature name */}
            <div className="space-y-1.5">
              <Label htmlFor="featureName">Feature / change name *</Label>
              <Input
                id="featureName"
                placeholder="e.g. Add Google OAuth login, Real-money wallet top-up, Export user data as CSV"
                value={featureName}
                onChange={(e) => setFeatureName(e.target.value)}
                disabled={running}
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="description">What does it do? What data does it touch? *</Label>
              <Textarea
                id="description"
                rows={4}
                placeholder="Describe what the feature does, what user data or system resources it accesses, how it interacts with other services, and any security-relevant context..."
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
                disabled={running}
              />
              <p className="text-xs text-slate-400">{description.length} characters (minimum 10)</p>
            </div>

            {/* Risk signals */}
            <div className="space-y-2">
              <Label>Risk signals (select all that apply)</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SIGNALS.map((signal) => (
                  <label
                    key={signal.key}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors text-sm
                      ${selectedSignals.includes(signal.key)
                        ? "border-blue-400 bg-blue-50 text-blue-800"
                        : "border-slate-200 hover:border-slate-300 text-slate-700"
                      }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={selectedSignals.includes(signal.key)}
                      onChange={() => toggleSignal(signal.key)}
                      disabled={running}
                    />
                    {signal.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Optional project link */}
            <div className="space-y-1.5">
              <Label htmlFor="project">Link to a project (optional)</Label>
              <select
                id="project"
                className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                disabled={running}
              >
                <option value="">— Standalone check (no project) —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <p className="text-xs text-slate-400">
                Linking to a project makes this check visible in the project's Checks tab.
              </p>
            </div>

            <Button type="submit" disabled={!canSubmit} className="w-full sm:w-auto">
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Run Checker
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <Card className={`border-2 ${
          result.verdict === "REQUIRED"
            ? "border-red-300 bg-red-50"
            : result.verdict === "RECOMMENDED"
            ? "border-amber-300 bg-amber-50"
            : "border-green-300 bg-green-50"
        }`}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <CardTitle className="text-lg">{result.featureName}</CardTitle>
              <VerdictBadge verdict={result.verdict} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Reasons */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Why</p>
              <ul className="space-y-1.5">
                {result.reasons.map((r, i) => (
                  <li key={i} className="text-sm text-slate-700 flex gap-2">
                    <span className="text-slate-400 shrink-0 mt-0.5">•</span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>

            {/* Risk signals */}
            {result.riskSignals.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Detected Risk Signals
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.riskSignals.map((s) => (
                    <span key={s} className="text-xs bg-white/70 border border-slate-300 text-slate-700 px-2 py-0.5 rounded-full">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested STRIDE categories */}
            {result.suggestedCategories.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Suggested STRIDE Focus Areas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.suggestedCategories.map((c) => (
                    <span key={c} className="text-xs bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-medium">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* CTA */}
            {(result.verdict === "REQUIRED" || result.verdict === "RECOMMENDED") && result.projectId && (
              <div className="pt-2 border-t border-slate-200">
                <Link
                  href={`/dashboard/projects/${result.projectId}/threat-models/new`}
                  className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:underline"
                >
                  <ExternalLink className="h-4 w-4" />
                  Start a threat model for this project
                </Link>
              </div>
            )}
            {(result.verdict === "REQUIRED" || result.verdict === "RECOMMENDED") && !result.projectId && (
              <div className="pt-2 border-t border-slate-200">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:underline"
                >
                  <ExternalLink className="h-4 w-4" />
                  Go to projects to start a threat model
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* History */}
      <div>
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Past Checks</h2>
        {loadingHistory ? (
          <div className="flex items-center gap-2 text-slate-500 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading history...
          </div>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-400">No checks yet. Run your first check above.</p>
        ) : (
          <div className="space-y-3">
            {history.map((c) => (
              <CheckHistoryCard key={c.id} check={c} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
