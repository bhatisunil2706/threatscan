"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  ArrowLeft,
  GitBranch,
  Loader2,
  Download,
  Copy,
  Check,
  Trash2,
  AlertTriangle,
  ChevronDown,
  Sparkles,
  ExternalLink,
  FileText,
} from "lucide-react"
import { DIAGRAM_TYPE_LABELS, DIAGRAM_TYPE_DESCRIPTIONS } from "@/lib/ai/diagram-types"
import type { DiagramType } from "@/lib/ai/diagram-types"

// ─── Types ─────────────────────────────────────────────────────────────────

type SavedDiagram = {
  id: string
  scope: string
  diagramType: string
  title: string
  mermaidCode: string
  notes: string | null
  repoSlug: string | null
  branch: string | null
  createdAt: string
  createdBy: { name: string | null; email: string }
}

type ServiceNode = { name: string; type: string }
type NetworkTopology = { services: ServiceNode[] }

type Project = {
  id: string
  name: string
  threatModels: Array<{
    networkTopology?: NetworkTopology | null
    techStack?: string[]
  }>
}

type BitbucketRepo = {
  slug: string
  fullName: string
  mainBranch: string
}

const DIAGRAM_TYPES: DiagramType[] = ["HLD", "LLD", "SEQUENCE", "ER", "DFD"]

// ─── Mermaid renderer component ─────────────────────────────────────────────

function MermaidDiagram({ code, id }: { code: string; id: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!code || !containerRef.current) return
    setError("")

    let cancelled = false
    ;(async () => {
      try {
        const mermaid = (await import("mermaid")).default
        mermaid.initialize({
          startOnLoad: false,
          theme: "default",
          // "strict": Mermaid escapes HTML in labels and disables click/script hooks.
          // Diagram code is AI output built from repo contents, so treat it as untrusted.
          securityLevel: "strict",
          flowchart: { htmlLabels: false, curve: "basis" },
          er: { diagramPadding: 20 },
        })
        const { svg } = await mermaid.render(`mermaid-${id}`, code)
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError("Could not render diagram. The Mermaid code may have a syntax error.")
          console.error("Mermaid render error:", e)
        }
      }
    })()

    return () => { cancelled = true }
  }, [code, id])

  if (error) {
    return (
      <div className="rounded-md bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-700">
        <AlertTriangle className="inline h-4 w-4 mr-1.5" />
        {error}
        <pre className="mt-2 text-xs bg-white border rounded p-2 overflow-auto max-h-40 text-slate-600 whitespace-pre-wrap">{code}</pre>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="w-full overflow-auto bg-white rounded-lg border border-slate-200 p-4 min-h-[200px] flex items-center justify-center"
    >
      <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
    </div>
  )
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function DiagramsPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string

  // Access control
  const [globalRole, setGlobalRole] = useState<string | null>(null)
  const [roleLoading, setRoleLoading] = useState(true)

  // Project data
  const [project, setProject] = useState<Project | null>(null)

  // Bitbucket repos
  const [repos, setRepos] = useState<BitbucketRepo[]>([])
  const [bbConfigured, setBbConfigured] = useState<boolean | null>(null)
  const [bbError, setBbError] = useState("")

  // Saved diagrams
  const [savedDiagrams, setSavedDiagrams] = useState<SavedDiagram[]>([])

  // Generator form state
  const [diagramType, setDiagramType] = useState<DiagramType>("HLD")
  const [scope, setScope] = useState("project")
  const [selectedRepo, setSelectedRepo] = useState("")
  const [branch, setBranch] = useState("main")
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState("")
  const [contextFilesRead, setContextFilesRead] = useState<string[]>([])

  // Current generated diagram (in-session, before it's saved)
  const [currentDiagram, setCurrentDiagram] = useState<SavedDiagram | null>(null)

  // Copy state
  const [copied, setCopied] = useState(false)

  // Viewed saved diagram
  const [viewingDiagram, setViewingDiagram] = useState<SavedDiagram | null>(null)

  // Delete
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // ── Load role ──
  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setGlobalRole(d.globalRole ?? null))
      .catch(() => setGlobalRole(null))
      .finally(() => setRoleLoading(false))
  }, [])

  // ── Load project ──
  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((r) => r.json())
      .then((d) => setProject(d.project ?? null))
      .catch(() => {})
  }, [projectId])

  // ── Load Bitbucket repos ──
  useEffect(() => {
    fetch("/api/integrations/bitbucket/repos")
      .then((r) => {
        if (r.status === 404) { setBbConfigured(false); return null }
        setBbConfigured(true)
        return r.json()
      })
      .then((d) => {
        if (!d) return
        const list: BitbucketRepo[] = (d.repos ?? []).map((r: { slug: string; fullName: string; mainBranch: string }) => ({
          slug: r.slug,
          fullName: r.fullName,
          mainBranch: r.mainBranch || "main",
        }))
        setRepos(list)
        if (list.length > 0) {
          setSelectedRepo(list[0].slug)
          setBranch(list[0].mainBranch)
        }
      })
      .catch(() => { setBbConfigured(false); setBbError("Failed to connect to Bitbucket. Check your integration settings.") })
  }, [])

  // ── Load saved diagrams ──
  const loadDiagrams = useCallback(() => {
    fetch(`/api/projects/${projectId}/diagrams`)
      .then((r) => r.json())
      .then((d) => setSavedDiagrams(d.diagrams ?? []))
      .catch(() => {})
  }, [projectId])

  useEffect(() => { loadDiagrams() }, [loadDiagrams])

  // ── Services for scope dropdown ──
  const services: ServiceNode[] = project?.threatModels?.[0]?.networkTopology?.services ?? []

  // ── Generate diagram ──
  const handleGenerate = async () => {
    if (!selectedRepo) return
    setGenerating(true)
    setGenError("")
    setContextFilesRead([])
    setCurrentDiagram(null)

    try {
      const res = await fetch(`/api/projects/${projectId}/diagrams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagramType, scope, repoSlug: selectedRepo, branch }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.code === "BITBUCKET_NOT_CONFIGURED") {
          setBbConfigured(false)
        }
        throw new Error(data.error || "Generation failed")
      }
      setCurrentDiagram(data.diagram)
      setContextFilesRead(data.contextFilesRead ?? [])
      loadDiagrams()
    } catch (err: unknown) {
      setGenError((err as Error).message || "Generation failed")
    } finally {
      setGenerating(false)
    }
  }

  // ── Copy mermaid code ──
  const handleCopy = async (code: string) => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // ── Download .md ──
  const handleDownload = (diagram: SavedDiagram) => {
    const date = new Date(diagram.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    const content = `# ${diagram.title}

Generated by ThreatScan · ${date}
Scope: ${diagram.scope === "project" ? "Entire Project" : diagram.scope}  |  Type: ${DIAGRAM_TYPE_LABELS[diagram.diagramType as DiagramType] ?? diagram.diagramType}

\`\`\`mermaid
${diagram.mermaidCode}
\`\`\`

${diagram.notes ? `> **Notes:** ${diagram.notes}` : ""}
`
    const blob = new Blob([content], { type: "text/markdown" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${diagram.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── Delete saved diagram ──
  const handleDelete = async (id: string) => {
    if (!confirm("Delete this diagram?")) return
    setDeletingId(id)
    try {
      const res = await fetch(`/api/projects/${projectId}/diagrams/${id}`, { method: "DELETE" })
      if (!res.ok) return
      setSavedDiagrams((prev) => prev.filter((d) => d.id !== id))
      if (viewingDiagram?.id === id) setViewingDiagram(null)
      if (currentDiagram?.id === id) setCurrentDiagram(null)
    } finally {
      setDeletingId(null)
    }
  }

  // ── Role check ──
  const hasAccess = globalRole
    ? ["ADMIN", "POLICY_MANAGER", "SECURITY_CHAMPION"].includes(globalRole)
    : false

  // ─── Render ──────────────────────────────────────────────────────────────

  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    )
  }

  const activeDiagram = viewingDiagram ?? currentDiagram

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <button
          onClick={() => router.push(`/dashboard/projects/${projectId}`)}
          className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {project?.name ?? "Project"}
        </button>
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <GitBranch className="h-6 w-6 text-teal-600" />
              Diagram Generator
            </h2>
            <p className="text-slate-500 mt-1 text-sm">
              Reads your repository and generates accurate HLD, LLD, Sequence, ER, and DFD diagrams using AI.
            </p>
          </div>
        </div>
      </div>

      {/* Access denied */}
      {!hasAccess && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="py-8 text-center">
            <AlertTriangle className="h-8 w-8 text-yellow-500 mx-auto mb-3" />
            <p className="font-semibold text-yellow-800">Access Restricted</p>
            <p className="text-sm text-yellow-600 mt-1">
              Diagram generation requires <strong>Security Champion</strong> role or above.
              Contact an admin to update your role.
            </p>
          </CardContent>
        </Card>
      )}

      {hasAccess && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ── Left: Generator form ── */}
          <div className="lg:col-span-1 space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-teal-600" />
                  Generate New Diagram
                </CardTitle>
                <CardDescription className="text-xs">
                  The AI reads your repo directly — route files, auth middleware, DB models, config — to produce accurate diagrams.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">

                {/* Diagram type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Diagram Type</label>
                  <div className="space-y-1.5">
                    {DIAGRAM_TYPES.map((type) => (
                      <label key={type} className={`flex items-start gap-2.5 cursor-pointer rounded-lg border p-2.5 transition-colors ${diagramType === type ? "border-teal-400 bg-teal-50" : "border-slate-200 hover:border-slate-300"}`}>
                        <input
                          type="radio"
                          name="diagramType"
                          value={type}
                          checked={diagramType === type}
                          onChange={() => setDiagramType(type)}
                          className="mt-0.5 accent-teal-600"
                        />
                        <div>
                          <p className={`text-xs font-medium ${diagramType === type ? "text-teal-800" : "text-slate-700"}`}>
                            {DIAGRAM_TYPE_LABELS[type]}
                          </p>
                          <p className="text-xs text-slate-400 leading-tight mt-0.5">
                            {DIAGRAM_TYPE_DESCRIPTIONS[type]}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Scope */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Scope</label>
                  <div className="relative">
                    <select
                      value={scope}
                      onChange={(e) => setScope(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none pr-8"
                    >
                      <option value="project">Entire Project</option>
                      {services.map((s) => (
                        <option key={s.name} value={s.name}>{s.name} ({s.type})</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  </div>
                  {services.length === 0 && (
                    <p className="text-xs text-slate-400">Run a threat model first to enable per-service scope.</p>
                  )}
                </div>

                {/* Repository */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Repository</label>

                  {bbConfigured === false && (
                    <div className="rounded-md bg-red-50 border border-red-200 p-3 space-y-2">
                      <p className="text-xs text-red-700 font-medium flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        Bitbucket not configured
                      </p>
                      <p className="text-xs text-red-600">
                        {bbError || "Add your Bitbucket workspace, username, and App Password in Integrations to enable diagram generation."}
                      </p>
                      <Link href="/dashboard/integrations">
                        <button className="inline-flex items-center gap-1 text-xs font-medium text-red-700 underline">
                          Go to Integrations <ExternalLink className="h-3 w-3" />
                        </button>
                      </Link>
                    </div>
                  )}

                  {bbConfigured === true && (
                    <>
                      <div className="relative">
                        <select
                          value={selectedRepo}
                          onChange={(e) => {
                            setSelectedRepo(e.target.value)
                            const repo = repos.find((r) => r.slug === e.target.value)
                            if (repo) setBranch(repo.mainBranch)
                          }}
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none pr-8"
                        >
                          {repos.map((r) => (
                            <option key={r.slug} value={r.slug}>{r.fullName}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                      </div>
                      <div className="flex items-center gap-2">
                        <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <input
                          value={branch}
                          onChange={(e) => setBranch(e.target.value)}
                          placeholder="main"
                          className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </>
                  )}

                  {bbConfigured === null && (
                    <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking Bitbucket…
                    </div>
                  )}
                </div>

                {/* Error */}
                {genError && (
                  <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                    <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                    {genError}
                  </div>
                )}

                {/* Generate button */}
                <Button
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                  onClick={handleGenerate}
                  disabled={generating || !selectedRepo || bbConfigured !== true}
                >
                  {generating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Reading repo &amp; generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4" />
                      Generate Diagram
                    </>
                  )}
                </Button>

                {generating && (
                  <p className="text-xs text-slate-400 text-center">
                    Reading route files, models, and middleware from the repo, then calling AI. This takes 15–30 seconds.
                  </p>
                )}

                {/* Context files read */}
                {contextFilesRead.length > 0 && !generating && (
                  <div className="rounded-md bg-teal-50 border border-teal-200 p-3 text-xs text-teal-700 space-y-1">
                    <p className="font-medium">Files read from repo ({contextFilesRead.length}):</p>
                    <ul className="space-y-0.5 max-h-32 overflow-y-auto">
                      {contextFilesRead.map((f) => (
                        <li key={f} className="font-mono truncate text-teal-600">{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Saved diagrams list */}
            {savedDiagrams.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Previously Generated</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y">
                    {savedDiagrams.map((d) => (
                      <div key={d.id} className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${viewingDiagram?.id === d.id ? "bg-teal-50" : "hover:bg-slate-50"}`}>
                        <button
                          className="flex-1 text-left min-w-0"
                          onClick={() => { setViewingDiagram(d); setCurrentDiagram(null) }}
                        >
                          <p className="text-xs font-medium text-slate-700 truncate">{d.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {DIAGRAM_TYPE_LABELS[d.diagramType as DiagramType] ?? d.diagramType}
                            {" · "}
                            {d.scope === "project" ? "Entire Project" : d.scope}
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(d.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            {" · "}{d.createdBy.name || d.createdBy.email}
                          </p>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleDownload(d)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            title="Download .md"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(d.id)}
                            disabled={deletingId === d.id}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                            title="Delete"
                          >
                            {deletingId === d.id
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              : <Trash2 className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* ── Right: Diagram viewer ── */}
          <div className="lg:col-span-2 space-y-4">
            {!activeDiagram && !generating && (
              <Card className="border-dashed">
                <CardContent className="py-20 text-center text-slate-400">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-20" />
                  <p className="text-base font-medium text-slate-500 mb-1">No diagram yet</p>
                  <p className="text-sm">
                    Select a diagram type and repository, then click{" "}
                    <strong className="text-teal-600">Generate Diagram</strong>.
                  </p>
                  {savedDiagrams.length > 0 && (
                    <p className="text-sm mt-2 text-slate-400">
                      Or click a previously generated diagram on the left to view it.
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {generating && (
              <Card>
                <CardContent className="py-20 text-center">
                  <Loader2 className="h-10 w-10 animate-spin text-teal-500 mx-auto mb-4" />
                  <p className="text-base font-semibold text-slate-700">Reading repository…</p>
                  <p className="text-sm text-slate-400 mt-1">
                    Scanning route files, auth middleware, DB models, and config. Then calling AI to generate your {DIAGRAM_TYPE_LABELS[diagramType]} diagram.
                  </p>
                </CardContent>
              </Card>
            )}

            {activeDiagram && !generating && (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="text-base truncate">{activeDiagram.title}</CardTitle>
                      <p className="text-xs text-slate-500 mt-1">
                        {DIAGRAM_TYPE_LABELS[activeDiagram.diagramType as DiagramType] ?? activeDiagram.diagramType}
                        {" · "}
                        Scope: {activeDiagram.scope === "project" ? "Entire Project" : activeDiagram.scope}
                        {activeDiagram.repoSlug && ` · ${activeDiagram.repoSlug}@${activeDiagram.branch}`}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopy(activeDiagram.mermaidCode)}
                      >
                        {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-green-500" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
                        {copied ? "Copied!" : "Copy Code"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(activeDiagram)}
                      >
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        Download .md
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Rendered diagram */}
                  <MermaidDiagram code={activeDiagram.mermaidCode} id={activeDiagram.id} />

                  {/* Notes */}
                  {activeDiagram.notes && (
                    <div className="rounded-md bg-blue-50 border border-blue-100 p-3 text-sm text-blue-700">
                      <p className="font-medium text-blue-800 mb-1 text-xs uppercase tracking-wide">AI Notes</p>
                      {activeDiagram.notes}
                    </div>
                  )}

                  {/* Raw Mermaid code (collapsible) */}
                  <details className="group">
                    <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 select-none list-none flex items-center gap-1">
                      <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                      View raw Mermaid code
                    </summary>
                    <pre className="mt-2 rounded-md bg-slate-900 text-slate-100 p-4 text-xs overflow-auto max-h-80 whitespace-pre leading-relaxed font-mono">
                      {activeDiagram.mermaidCode}
                    </pre>
                  </details>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
