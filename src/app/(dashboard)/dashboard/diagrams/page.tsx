"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useGitRepos } from "@/lib/ui/use-git-repos"
import { GitProviderTabs } from "@/components/integrations/git-repo-picker"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  GitBranch,
  Loader2,
  AlertTriangle,
  Download,
  Copy,
  Check,
  Trash2,
  Sparkles,
  ExternalLink,
  FileText,
  ChevronDown,
  Search,
  X,
  FolderOpen,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Tag,
  Link2,
  Link2Off,
} from "lucide-react"
import Link from "next/link"
import { DIAGRAM_TYPE_LABELS, DIAGRAM_TYPE_DESCRIPTIONS } from "@/lib/ai/diagram-types"
import type { DiagramType } from "@/lib/ai/diagram-types"

// ─── Types ────────────────────────────────────────────────────────────────────

type BitbucketProject = {
  key: string
  name: string
  description: string
}

type BitbucketRepo = {
  slug: string
  fullName: string
  description?: string
  mainBranch: string
}

type SavedDiagram = {
  id: string
  diagramType: string
  scope: string
  title: string
  mermaidCode: string
  notes: string | null
  repoSlug: string
  repoFullName: string | null
  branch: string
  contextFiles: string[]
  createdAt: string
  createdBy: { name: string | null; email: string }
  threatModelId: string | null
  threatModel: { id: string; name: string; project: { id: string; name: string } } | null
}

type TagProject = { id: string; name: string; threatModels: { id: string; name: string; version: number }[] }

const DIAGRAM_TYPES: DiagramType[] = ["HLD", "LLD", "SEQUENCE", "ER", "DFD"]

// ─── SVG download ─────────────────────────────────────────────────────────────

function downloadSvg(svgSource: SVGSVGElement | HTMLElement | null, filename: string) {
  let svgEl: SVGSVGElement | null = null
  if (svgSource instanceof SVGSVGElement) {
    svgEl = svgSource
  } else if (svgSource instanceof HTMLElement) {
    svgEl = svgSource.querySelector("svg")
  }
  if (!svgEl) {
    alert("Diagram not ready — please wait a moment and try again.")
    return
  }
  const clone = svgEl.cloneNode(true) as SVGSVGElement
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink")
  const data = new XMLSerializer().serializeToString(clone)
  const url = URL.createObjectURL(new Blob([data], { type: "image/svg+xml" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `${filename}.svg`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ─── Patch: Mermaid v11 removeChild bug ──────────────────────────────────────
// Mermaid v11's flowchart renderer (D3.js) sometimes calls
// parent.removeChild(node) where node is no longer a child of parent
// (async scheduling race in its layout engine). This throws a synchronous
// NotFoundError outside any Promise chain. React 18 promotes all Uncaught
// errors from window.onerror to a fatal crash and shows the "reload error" page.
//
// Fix: make removeChild resilient — if the node is not actually a child,
// return it silently instead of throwing. All valid removeChild calls
// (where node IS a child) are unaffected and work exactly as before.
if (typeof window !== "undefined") {
  const _origRemoveChild = Node.prototype.removeChild
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(Node.prototype as any).removeChild = function <T extends Node>(child: T): T {
    if (this.contains(child)) {
      return _origRemoveChild.call(this, child) as T
    }
    // Node is not a child — silently no-op instead of throwing NotFoundError
    return child
  }
}

// ─── Mermaid singleton init ───────────────────────────────────────────────────
// Initialize mermaid once globally — calling initialize() on every render
// resets internal state and causes repeated render calls to throw.
let mermaidInitialized = false
async function getMermaid() {
  const mermaid = (await import("mermaid")).default
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: "default",
      // "strict": Mermaid escapes HTML in labels and disables click/script hooks.
      // Diagram code is AI output built from repo contents, so treat it as untrusted.
      securityLevel: "strict",
      flowchart: { htmlLabels: false, curve: "basis" },
    })
    mermaidInitialized = true
  }
  return mermaid
}

// ─── Mermaid render counter ───────────────────────────────────────────────────
// Each render attempt gets a unique ID so there is never a stale element
// collision between concurrent render attempts.
let mermaidRenderCount = 0

// ─── Mermaid renderer ─────────────────────────────────────────────────────────

function MermaidDiagram({
  code,
  id,
  onSvgReady,
  onClickEnlarge,
}: {
  code: string
  id: string
  onSvgReady?: (svgEl: SVGSVGElement | null) => void
  onClickEnlarge?: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState("")
  const [rendered, setRendered] = useState(false)
  // Keep onSvgReady in a ref so it never triggers the effect
  const onSvgReadyRef = useRef(onSvgReady)
  useEffect(() => { onSvgReadyRef.current = onSvgReady }, [onSvgReady])

  useEffect(() => {
    if (!code || !containerRef.current) return
    setError("")
    setRendered(false)
    let cancelled = false
    // Use a unique renderId per render attempt.
    // Mermaid manages its own temp element lifecycle; if we remove that element
    // during React cleanup while Mermaid's synchronous DOM callbacks are still
    // running, we get an Uncaught NotFoundError that crashes React 18.
    // Using a fresh ID means cleanup of a stale ID never touches the current render.
    const renderId = `mermaid-r${++mermaidRenderCount}`
    ;(async () => {
      try {
        const mermaid = await getMermaid()
        const { svg } = await mermaid.render(renderId, code)
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg
          setRendered(true)
          setTimeout(() => {
            const svgEl = containerRef.current?.querySelector("svg") as SVGSVGElement | null
            if (svgEl) {
              const bbox = svgEl.getBoundingClientRect()
              if (!svgEl.getAttribute("width")) svgEl.setAttribute("width", String(bbox.width || 800))
              if (!svgEl.getAttribute("height")) svgEl.setAttribute("height", String(bbox.height || 600))
            }
            onSvgReadyRef.current?.(svgEl)
          }, 100)
        }
      } catch (e) {
        if (!cancelled) {
          setError("Could not render — the Mermaid syntax may have an error.")
          console.error("Mermaid render error:", e)
          onSvgReadyRef.current?.(null)
        }
      }
    })()
    // Only mark cancelled — do NOT remove Mermaid's temp element here.
    // Mermaid fires removeChild in a sync callback outside our Promise chain;
    // calling element.remove() from cleanup races with that and causes
    // Uncaught NotFoundError → React 18 crashes the whole page.
    return () => { cancelled = true }
  }, [code, id]) // onSvgReady intentionally excluded — stored in ref above

  if (error) {
    return (
      <div className="rounded-md bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-700 space-y-2">
        <p><AlertTriangle className="inline h-4 w-4 mr-1.5" />{error}</p>
        <pre className="text-xs bg-white border rounded p-2 overflow-auto max-h-40 text-slate-600 whitespace-pre-wrap">{code}</pre>
      </div>
    )
  }

  return (
    <div className="relative group">
      <div
        ref={containerRef}
        className="w-full overflow-auto bg-white rounded-lg border border-slate-200 p-4 min-h-[180px] flex items-center justify-center cursor-zoom-in"
        onClick={onClickEnlarge}
        title="Click to enlarge"
      >
        {!rendered && <Loader2 className="h-5 w-5 animate-spin text-slate-300" />}
      </div>
      {rendered && onClickEnlarge && (
        <button
          onClick={onClickEnlarge}
          className="absolute top-2 right-2 p-1.5 rounded bg-white/80 border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-white opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
          title="Enlarge"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

// ─── Zoom/Lightbox Modal ──────────────────────────────────────────────────────

function DiagramModal({
  diagram,
  onClose,
}: {
  diagram: SavedDiagram
  onClose: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState("")

  const MIN_ZOOM = 0.25
  const MAX_ZOOM = 4

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.25).toFixed(2)))
      if (e.key === "-") setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.25).toFixed(2)))
      if (e.key === "0") setZoom(1)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [onClose])

  useEffect(() => {
    if (!containerRef.current) return
    let cancelled = false
    const renderId = `mermaid-r${++mermaidRenderCount}`
    ;(async () => {
      try {
        const mermaid = await getMermaid()
        const { svg } = await mermaid.render(renderId, diagram.mermaidCode)
        if (cancelled || !containerRef.current) return
        containerRef.current.innerHTML = svg
        const svgEl = containerRef.current.querySelector("svg") as SVGSVGElement | null
        if (svgEl) {
          svgEl.style.width = "100%"
          svgEl.style.height = "auto"
          svgEl.style.maxWidth = "none"
          const bbox = svgEl.getBoundingClientRect()
          if (!svgEl.getAttribute("width")) svgEl.setAttribute("width", String(bbox.width || 1200))
          if (!svgEl.getAttribute("height")) svgEl.setAttribute("height", String(bbox.height || 900))
        }
      } catch (e) {
        if (!cancelled) {
          setError("Render error in fullscreen view.")
          console.error(e)
        }
      }
    })()
    return () => { cancelled = true }
  }, [diagram.id, diagram.mermaidCode])

  const safeName = diagram.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 flex flex-col"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b shrink-0 gap-4 flex-wrap">
        <div className="min-w-0">
          <p className="font-semibold text-slate-800 truncate text-sm">{diagram.title}</p>
          <p className="text-xs text-slate-500">{DIAGRAM_TYPE_LABELS[diagram.diagramType as DiagramType] ?? diagram.diagramType}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Zoom controls */}
          <div className="flex items-center gap-1 border rounded-md px-1 bg-slate-50">
            <button
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.25).toFixed(2)))}
              className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30"
              disabled={zoom <= MIN_ZOOM}
              title="Zoom out (−)"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="text-xs font-mono text-slate-600 hover:text-teal-600 w-12 text-center py-1"
              title="Reset zoom (0)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.25).toFixed(2)))}
              className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-30"
              disabled={zoom >= MAX_ZOOM}
              title="Zoom in (+)"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          {/* Download button */}
          <button
            onClick={() => downloadSvg(containerRef.current, safeName)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            title="Download SVG"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </button>

          <button
            onClick={onClose}
            className="p-1.5 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100"
            title="Close (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Keyboard hint */}
      <p className="text-center text-xs text-white/50 py-1 shrink-0">
        + / − to zoom · 0 to reset · Esc to close · click outside to close
      </p>

      {/* Diagram area */}
      <div className="flex-1 overflow-auto p-8">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: "top center", transition: "transform 0.15s ease" }}
        >
          {error ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded p-6 text-yellow-700 text-sm max-w-lg mx-auto">
              <AlertTriangle className="inline h-4 w-4 mr-1.5" />{error}
            </div>
          ) : (
            <div
              ref={containerRef}
              className="bg-white rounded-xl shadow-xl p-8 min-h-[300px] flex items-center justify-center"
            >
              <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Generic searchable dropdown ─────────────────────────────────────────────

type DropdownItem = { id: string; label: string; sublabel?: string }

function SearchableDropdown({
  items,
  selectedId,
  onSelect,
  placeholder,
  icon: Icon,
  emptyText = "No items found",
}: {
  items: DropdownItem[]
  selectedId: string
  onSelect: (item: DropdownItem) => void
  placeholder: string
  icon: React.ElementType
  emptyText?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const ref = useRef<HTMLDivElement>(null)

  const filtered = items.filter(
    (i) =>
      i.label.toLowerCase().includes(search.toLowerCase()) ||
      (i.sublabel ?? "").toLowerCase().includes(search.toLowerCase())
  )

  const selected = items.find((i) => i.id === selectedId)

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
      >
        <span className={selected ? "text-slate-800" : "text-slate-400"}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="p-2 border-b">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                autoFocus
                type="text"
                placeholder={`Search ${items.length} items…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded border border-slate-200 pl-8 pr-7 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{emptyText}</p>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { onSelect(item); setOpen(false); setSearch("") }}
                  className={`w-full text-left px-3 py-2.5 flex items-start gap-2 transition-colors ${
                    selectedId === item.id ? "bg-teal-50 border-l-2 border-teal-500" : "hover:bg-slate-50 border-l-2 border-transparent"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${selectedId === item.id ? "text-teal-600" : "text-slate-400"}`} />
                  <div className="min-w-0">
                    <p className={`text-sm font-medium truncate ${selectedId === item.id ? "text-teal-800" : "text-slate-700"}`}>{item.label}</p>
                    {item.sublabel && <p className="text-xs text-slate-400 truncate">{item.sublabel}</p>}
                  </div>
                  {selectedId === item.id && <Check className="h-3.5 w-3.5 text-teal-600 shrink-0 ml-auto mt-0.5" />}
                </button>
              ))
            )}
          </div>

          <div className="px-3 py-1.5 bg-slate-50 border-t text-xs text-slate-400">
            {filtered.length === items.length
              ? `${items.length} items`
              : `${filtered.length} of ${items.length} matching`}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function DiagramsPage() {
  // Access
  const [globalRole, setGlobalRole] = useState<string | null>(null)
  const [roleLoading, setRoleLoading] = useState(true)

  // Connected Git host (auto-detected: GitHub, GitLab or Bitbucket) and its repositories
  const git = useGitRepos()
  const isBitbucket = git.provider === "bitbucket"

  // Bitbucket projects (whole-project mode is Bitbucket only)
  const [projects, setProjects] = useState<BitbucketProject[]>([])
  const [selectedProjectKey, setSelectedProjectKey] = useState("")

  // Repos
  const [projectRepos, setProjectRepos] = useState<BitbucketRepo[]>([])
  const [reposLoading, setReposLoading] = useState(false)
  const [selectedRepoSlug, setSelectedRepoSlug] = useState("")
  const [branch, setBranch] = useState("main")

  // Diagram type
  const [diagramType, setDiagramType] = useState<DiagramType>("HLD")

  // Generation
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState("")

  // Results
  const [currentDiagram, setCurrentDiagram] = useState<SavedDiagram | null>(null)
  const [currentDiagramSet, setCurrentDiagramSet] = useState<SavedDiagram[] | null>(null)
  const [activeDiagramSetIdx, setActiveDiagramSetIdx] = useState(0)
  const [scanStats, setScanStats] = useState<{ totalRepos: number; successCount: number; deepScannedCount: number; edgeCount: number } | null>(null)
  const [contextFiles, setContextFiles] = useState<string[]>([])
  const [reposScanned, setReposScanned] = useState<string[]>([])
  const [viewingDiagram, setViewingDiagram] = useState<SavedDiagram | null>(null)
  const [savedDiagrams, setSavedDiagrams] = useState<SavedDiagram[]>([])

  // SVG ref — container holding the rendered diagram
  const diagramViewerRef = useRef<HTMLDivElement>(null)

  // Modal
  const [modalDiagram, setModalDiagram] = useState<SavedDiagram | null>(null)

  // UI
  const [copied, setCopied] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Left-panel tabs
  const [leftTab, setLeftTab] = useState<"generate" | "history">("generate")
  const [historySearch, setHistorySearch] = useState("")
  const [historyProjectFilter, setHistoryProjectFilter] = useState("") // "" = All
  const [historyPage, setHistoryPage] = useState(1)
  const HISTORY_PAGE_SIZE = 10

  // ── Tag-to-threat-model state ──
  const [tagProjects, setTagProjects] = useState<TagProject[]>([])
  const [taggingDiagramId, setTaggingDiagramId] = useState<string | null>(null)
  const [tagSelectedProjectId, setTagSelectedProjectId] = useState("")
  const [tagSelectedTmId, setTagSelectedTmId] = useState("")
  const [tagSaving, setTagSaving] = useState(false)

  // ── Fetch role ──
  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setGlobalRole(d.globalRole ?? null))
      .catch(() => setGlobalRole(null))
      .finally(() => setRoleLoading(false))
  }, [])

  // ── Fetch Bitbucket projects when Bitbucket is the selected host ──
  useEffect(() => {
    if (!isBitbucket) return
    let cancelled = false
    fetch("/api/integrations/bitbucket/projects")
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => { if (!cancelled) setProjects(d.projects ?? []) })
      .catch(() => { if (!cancelled) setProjects([]) })
    return () => { cancelled = true }
  }, [isBitbucket])

  const switchProvider = () => {
    setSelectedProjectKey("")
    setSelectedRepoSlug("")
    setProjectRepos([])
  }

  // ── When project is selected, fetch repos for that project ──
  useEffect(() => {
    if (!selectedProjectKey) {
      setProjectRepos([])
      setSelectedRepoSlug("")
      return
    }
    setReposLoading(true)
    setSelectedRepoSlug("")
    fetch(`/api/integrations/bitbucket/repos?projectKey=${encodeURIComponent(selectedProjectKey)}`)
      .then((r) => r.json())
      .then((d) => {
        const repos: BitbucketRepo[] = (d.repos ?? []).map((r: BitbucketRepo) => ({
          slug: r.slug,
          fullName: r.fullName,
          description: r.description,
          mainBranch: r.mainBranch || "main",
        }))
        setProjectRepos(repos)
      })
      .catch(() => setProjectRepos([]))
      .finally(() => setReposLoading(false))
  }, [selectedProjectKey])

  // ── Fetch saved diagrams ──
  const loadDiagrams = useCallback(() => {
    fetch("/api/diagrams")
      .then((r) => r.json())
      .then((d) => setSavedDiagrams(d.diagrams ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => { loadDiagrams() }, [loadDiagrams])

  // ── Fetch tag options (projects + threat models) ──
  useEffect(() => {
    fetch("/api/diagram-tag-options")
      .then((r) => r.json())
      .then((d) => setTagProjects(d.projects ?? []))
      .catch(() => {})
  }, [])

  // ── Generate ──
  const handleGenerate = async () => {
    setGenerating(true)
    setGenError("")
    setContextFiles([])
    setReposScanned([])
    setCurrentDiagram(null)
    setCurrentDiagramSet(null)
    setScanStats(null)
    setViewingDiagram(null)

    try {
      let body: Record<string, unknown>
      if (selectedProjectKey && !selectedRepoSlug) {
        const project = projects.find((p) => p.key === selectedProjectKey)
        body = { diagramType, projectKey: selectedProjectKey, projectName: project?.name ?? selectedProjectKey }
      } else {
        const repo = repoPickerList.find((r) => r.slug === selectedRepoSlug)
        body = {
          diagramType,
          provider: git.provider,
          repoSlug: selectedRepoSlug,
          repoFullName: repo?.fullName ?? selectedRepoSlug,
          branch: branch || repo?.mainBranch || "main",
        }
      }

      const res = await fetch("/api/diagrams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Generation failed")

      // Project mode returns { diagrams: [...3], scanStats }
      // Single-repo mode returns { diagram }
      if (data.diagrams) {
        setCurrentDiagramSet(data.diagrams)
        setActiveDiagramSetIdx(0)
        setScanStats(data.scanStats ?? null)
        setReposScanned(data.reposScanned ?? [])
      } else {
        setCurrentDiagram(data.diagram)
        setContextFiles(data.diagram.contextFiles ?? [])
        setReposScanned(data.reposScanned ?? [])
      }
      loadDiagrams()
    } catch (err: unknown) {
      setGenError((err as Error).message || "Generation failed")
    } finally {
      setGenerating(false)
    }
  }

  const handleCopy = async (code: string) => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadMd = (d: SavedDiagram) => {
    const date = new Date(d.createdAt).toLocaleString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
    const scopeLabel = d.scope.startsWith("project:") ? `Project: ${d.scope.replace("project:", "")}` : "Entire Repository"
    const content = `# ${d.title}\n\nGenerated by ThreatScan · ${date}\nRepo: ${d.repoFullName ?? d.repoSlug}  |  Type: ${DIAGRAM_TYPE_LABELS[d.diagramType as DiagramType] ?? d.diagramType}  |  Scope: ${scopeLabel}\n\n\`\`\`mermaid\n${d.mermaidCode}\n\`\`\`\n\n${d.notes ? `> **Notes:** ${d.notes}` : ""}\n`
    const blob = new Blob([content], { type: "text/markdown" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${d.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this diagram?")) return
    setDeletingId(id)
    try {
      const res = await fetch(`/api/diagrams/${id}`, { method: "DELETE" })
      if (!res.ok) return
      setSavedDiagrams((prev) => prev.filter((d) => d.id !== id))
      if (viewingDiagram?.id === id) setViewingDiagram(null)
      if (currentDiagram?.id === id) setCurrentDiagram(null)
    } finally {
      setDeletingId(null)
    }
  }

  const openTagPanel = (diagramId: string) => {
    const d = savedDiagrams.find((x) => x.id === diagramId) ?? (currentDiagram?.id === diagramId ? currentDiagram : null)
    // Pre-select current tag if any
    setTagSelectedProjectId(d?.threatModel?.project?.id ?? "")
    setTagSelectedTmId(d?.threatModelId ?? "")
    setTaggingDiagramId(diagramId)
  }

  const handleSaveTag = async () => {
    if (!taggingDiagramId || !tagSelectedTmId) return
    setTagSaving(true)
    try {
      const res = await fetch(`/api/diagrams/${taggingDiagramId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threatModelId: tagSelectedTmId }),
      })
      if (!res.ok) return
      const { diagram: updated } = await res.json()
      const applyUpdate = (d: SavedDiagram) =>
        d.id === taggingDiagramId ? { ...d, threatModelId: updated.threatModelId, threatModel: updated.threatModel } : d
      setSavedDiagrams((prev) => prev.map(applyUpdate))
      if (currentDiagram?.id === taggingDiagramId) setCurrentDiagram((d) => d ? applyUpdate(d) : d)
      if (viewingDiagram?.id === taggingDiagramId) setViewingDiagram((d) => d ? applyUpdate(d) : d)
      setTaggingDiagramId(null)
    } finally {
      setTagSaving(false)
    }
  }

  const handleRemoveTag = async (diagramId: string) => {
    const res = await fetch(`/api/diagrams/${diagramId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threatModelId: null }),
    })
    if (!res.ok) return
    const clearTag = (d: SavedDiagram) =>
      d.id === diagramId ? { ...d, threatModelId: null, threatModel: null } : d
    setSavedDiagrams((prev) => prev.map(clearTag))
    if (currentDiagram?.id === diagramId) setCurrentDiagram((d) => d ? clearTag(d) : d)
    if (viewingDiagram?.id === diagramId) setViewingDiagram((d) => d ? clearTag(d) : d)
  }

  // ── History filters + pagination ─────────────────────────────────────────
  // Unique dashboard project names derived from saved diagrams
  const historyProjectOptions: { id: string; label: string }[] = [
    { id: "", label: "All Projects" },
    ...Array.from(
      new Map(
        savedDiagrams
          .filter((d) => d.threatModel?.project)
          .map((d) => [d.threatModel!.project.id, d.threatModel!.project.name])
      ).entries()
    ).map(([id, name]) => ({ id, label: name })),
    // Only add "Untagged" if there are any untagged diagrams
    ...(savedDiagrams.some((d) => !d.threatModel) ? [{ id: "__untagged__", label: "Untagged" }] : []),
  ]

  const filteredDiagrams = savedDiagrams.filter((d) => {
    // Project filter
    if (historyProjectFilter === "__untagged__" && d.threatModel) return false
    if (historyProjectFilter && historyProjectFilter !== "__untagged__" && d.threatModel?.project?.id !== historyProjectFilter) return false
    // Name search
    if (historySearch && !d.title.toLowerCase().includes(historySearch.toLowerCase())) return false
    return true
  })
  const totalHistoryPages = Math.max(1, Math.ceil(filteredDiagrams.length / HISTORY_PAGE_SIZE))
  const pagedDiagrams = filteredDiagrams.slice(
    (historyPage - 1) * HISTORY_PAGE_SIZE,
    historyPage * HISTORY_PAGE_SIZE
  )

  const activeDiagram = viewingDiagram ?? currentDiagram
  const activeDiagramSetItem = currentDiagramSet?.[activeDiagramSetIdx] ?? null
  const hasAccess = globalRole ? ["ADMIN", "POLICY_MANAGER", "SECURITY_CHAMPION"].includes(globalRole) : false
  const repoPickerList: BitbucketRepo[] = isBitbucket && selectedProjectKey ? projectRepos : git.repos
  const canGenerate =
    git.status === "ready" &&
    !generating &&
    ((!!selectedProjectKey && !selectedRepoSlug) || !!selectedRepoSlug)
  const isProjectMode = !!selectedProjectKey && !selectedRepoSlug

  const activeSafeName = activeDiagram?.title.replace(/[^a-z0-9]/gi, "-").toLowerCase() ?? "diagram"
  const tagThreatModels = tagProjects.find((p) => p.id === tagSelectedProjectId)?.threatModels ?? []

  // ─── Loading ──────────────────────────────────────────────────────────────

  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    )
  }

  if (!hasAccess) {
    return (
      <div className="max-w-lg mx-auto mt-16">
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="py-10 text-center">
            <AlertTriangle className="h-8 w-8 text-yellow-500 mx-auto mb-3" />
            <p className="font-semibold text-yellow-800">Access Restricted</p>
            <p className="text-sm text-yellow-600 mt-1">
              Diagram generation requires <strong>Security Champion</strong> role or above.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Main layout ──────────────────────────────────────────────────────────

  return (
    <>
      {/* Zoom Modal */}
      {modalDiagram && (
        <DiagramModal diagram={modalDiagram} onClose={() => setModalDiagram(null)} />
      )}

      {/* Tag-to-Threat-Model Panel */}
      {taggingDiagramId && (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                <Tag className="h-4 w-4 text-teal-600" /> Tag to Threat Model
              </h3>
              <button onClick={() => setTaggingDiagramId(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Link this diagram to a threat model so it appears under that model&apos;s Diagrams tab.
            </p>

            {/* Project selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Project</label>
              <div className="relative">
                <select
                  value={tagSelectedProjectId}
                  onChange={(e) => { setTagSelectedProjectId(e.target.value); setTagSelectedTmId("") }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none pr-8"
                >
                  <option value="">Select a project…</option>
                  {tagProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {/* Threat model selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Threat Model</label>
              <div className="relative">
                <select
                  value={tagSelectedTmId}
                  onChange={(e) => setTagSelectedTmId(e.target.value)}
                  disabled={!tagSelectedProjectId}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none pr-8 disabled:opacity-50"
                >
                  <option value="">Select a threat model…</option>
                  {tagThreatModels.map((tm) => (
                    <option key={tm.id} value={tm.id}>{tm.name} (v{tm.version})</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              </div>
              {tagSelectedProjectId && tagThreatModels.length === 0 && (
                <p className="text-xs text-slate-400 italic">No threat models in this project yet.</p>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
                onClick={handleSaveTag}
                disabled={!tagSelectedTmId || tagSaving}
              >
                {tagSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Link2 className="h-4 w-4 mr-1.5" />Save Tag</>}
              </Button>
              <Button variant="outline" onClick={() => setTaggingDiagramId(null)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <GitBranch className="h-6 w-6 text-teal-600" />
            Diagram Generator
          </h2>
          <p className="text-slate-500 mt-1 text-sm">
            Select a repository from GitHub, GitLab or Bitbucket. AI reads the codebase to generate accurate architecture diagrams.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── Left panel: tabbed card ── */}
          <div className="lg:col-span-1">
            <Card className="flex flex-col">
              {/* Tab bar */}
              <div className="flex border-b border-slate-200 shrink-0">
                <button
                  onClick={() => setLeftTab("generate")}
                  className={`flex-1 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    leftTab === "generate"
                      ? "border-teal-500 text-teal-700 bg-teal-50/50"
                      : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Generate New
                </button>
                <button
                  onClick={() => setLeftTab("history")}
                  className={`flex-1 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    leftTab === "history"
                      ? "border-teal-500 text-teal-700 bg-teal-50/50"
                      : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Previously Generated
                  {savedDiagrams.length > 0 && (
                    <span className={`text-xs font-semibold rounded-full px-1.5 py-0.5 leading-none ${
                      leftTab === "history" ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-500"
                    }`}>
                      {savedDiagrams.length}
                    </span>
                  )}
                </button>
              </div>

              {/* ── Generate tab ── */}
              {leftTab === "generate" && (
                <CardContent className="space-y-4 pt-4">

                  {git.status === "none" && (
                    <div className="rounded-md bg-red-50 border border-red-200 p-3 space-y-2">
                      <p className="text-xs text-red-700 font-medium flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        No Git host connected
                      </p>
                      <p className="text-xs text-red-600">
                        Connect GitHub, GitLab or Bitbucket in Integrations to start generating diagrams.
                      </p>
                      <Link href="/dashboard/integrations">
                        <button className="inline-flex items-center gap-1 text-xs font-medium text-red-700 underline">
                          Go to Integrations <ExternalLink className="h-3 w-3" />
                        </button>
                      </Link>
                    </div>
                  )}

                  {git.status === "loading" && (
                    <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting connected Git hosts…
                    </div>
                  )}

                  {(git.status === "ready" || git.status === "error") && (
                    <>
                      <GitProviderTabs git={git} onChange={switchProvider} />

                      {git.status === "error" && (
                        <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                          <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                          {git.error}{" "}
                          <Link href="/dashboard/integrations" className="underline">Check Integrations</Link>
                        </div>
                      )}
                    </>
                  )}

                  {git.status === "ready" && (
                    <>
                      {/* Bitbucket Project (optional) */}
                      {isBitbucket && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                          <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
                          Bitbucket Project
                          <span className="text-slate-400 font-normal">(optional)</span>
                        </label>
                        {projects.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">No projects found in this workspace.</p>
                        ) : (
                          <div className="space-y-1">
                            <SearchableDropdown
                              items={projects.map((p) => ({ id: p.key, label: p.name, sublabel: p.key }))}
                              selectedId={selectedProjectKey}
                              onSelect={(item) => setSelectedProjectKey(item.id)}
                              placeholder="Select a project…"
                              icon={FolderOpen}
                              emptyText="No projects match"
                            />
                            {selectedProjectKey && (
                              <button
                                type="button"
                                onClick={() => { setSelectedProjectKey(""); setSelectedRepoSlug("") }}
                                className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1"
                              >
                                <X className="h-3 w-3" /> Clear project
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      )}

                      {selectedProjectKey && !selectedRepoSlug && (
                        <div className="rounded-md bg-teal-50 border border-teal-200 p-2.5 text-xs text-teal-700">
                          <p className="font-medium">Project scan mode</p>
                          <p className="mt-0.5 text-teal-600">
                            All repositories will be inventoried. Generates <strong>HLD + DFD + LLD</strong> as a complete threat modeling diagram set. Diagram type selection is ignored in project mode.
                          </p>
                        </div>
                      )}

                      {/* Repository (optional when project selected) */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                          <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                          Repository
                          {selectedProjectKey
                            ? <span className="text-slate-400 font-normal">(optional)</span>
                            : <span className="text-slate-400 font-normal">(required)</span>
                          }
                        </label>

                        {reposLoading || git.reposLoading ? (
                          <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading repositories…
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <SearchableDropdown
                              items={repoPickerList.map((r) => ({ id: r.slug, label: r.fullName, sublabel: r.description }))}
                              selectedId={selectedRepoSlug}
                              onSelect={(item) => {
                                setSelectedRepoSlug(item.id)
                                const repo = repoPickerList.find((r) => r.slug === item.id)
                                if (repo) setBranch(repo.mainBranch)
                              }}
                              placeholder={selectedProjectKey ? "Select a repo (or leave blank for whole project)…" : "Select a repository…"}
                              icon={GitBranch}
                              emptyText="No repositories match"
                            />
                            {selectedRepoSlug && (
                              <button
                                type="button"
                                onClick={() => setSelectedRepoSlug("")}
                                className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1"
                              >
                                <X className="h-3 w-3" /> Clear repository
                              </button>
                            )}
                          </div>
                        )}

                        {selectedRepoSlug && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <input
                              value={branch}
                              onChange={(e) => setBranch(e.target.value)}
                              placeholder="Branch (e.g. main)"
                              className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Diagram type */}
                  {isProjectMode ? (
                    <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 space-y-2">
                      <p className="text-xs font-medium text-teal-800">Diagram Types — All 3 Generated</p>
                      <div className="space-y-1.5">
                        {(["HLD", "DFD", "LLD"] as DiagramType[]).map((type) => (
                          <div key={type} className="flex items-start gap-2.5 rounded-md border border-teal-100 bg-white px-2.5 py-2">
                            <Check className="h-3.5 w-3.5 mt-0.5 text-teal-500 shrink-0" />
                            <div>
                              <p className="text-xs font-medium text-teal-800">{DIAGRAM_TYPE_LABELS[type]}</p>
                              <p className="text-xs text-slate-400 leading-tight mt-0.5">{DIAGRAM_TYPE_DESCRIPTIONS[type]}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700">Diagram Type</label>
                      <div className="space-y-1.5">
                        {DIAGRAM_TYPES.map((type) => (
                          <label
                            key={type}
                            className={`flex items-start gap-2.5 cursor-pointer rounded-lg border p-2.5 transition-colors ${
                              diagramType === type ? "border-teal-400 bg-teal-50" : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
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
                  )}

                  {genError && (
                    <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                      <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                      {genError}
                    </div>
                  )}

                  <Button
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                    onClick={handleGenerate}
                    disabled={!canGenerate}
                  >
                    {generating ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Reading repo &amp; generating…</>
                    ) : (
                      <><Sparkles className="mr-2 h-4 w-4" />Generate Diagram</>
                    )}
                  </Button>

                  {generating && (
                    <p className="text-xs text-slate-400 text-center">
                      {isProjectMode
                        ? "Reading all repositories in this project, then calling AI. May take 30–60 seconds."
                        : "Reading route files, models, and middleware from the repository, then calling AI. Takes 15–30 seconds."}
                    </p>
                  )}

                  {!generating && (reposScanned.length > 0 || contextFiles.length > 0) && (
                    <div className="rounded-md bg-teal-50 border border-teal-200 p-3 text-xs text-teal-700 space-y-1">
                      {reposScanned.length > 0 && (
                        <>
                          <p className="font-medium">Repositories scanned ({reposScanned.length}):</p>
                          <ul className="space-y-0.5 mb-1">
                            {reposScanned.map((r) => (
                              <li key={r} className="font-mono truncate text-teal-600">{r}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {contextFiles.length > 0 && (
                        <>
                          <p className="font-medium">Files read ({contextFiles.length}):</p>
                          <ul className="max-h-28 overflow-y-auto space-y-0.5">
                            {contextFiles.map((f) => (
                              <li key={f} className="font-mono truncate text-teal-600">{f}</li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              )}

              {/* ── History tab ── */}
              {leftTab === "history" && (
                <div className="flex flex-col">
                  {/* Filters */}
                  <div className="px-4 pt-3 pb-2 border-b border-slate-100 space-y-2">
                    {/* Project dropdown */}
                    <div className="relative">
                      <FolderOpen className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                      <select
                        value={historyProjectFilter}
                        onChange={(e) => { setHistoryProjectFilter(e.target.value); setHistoryPage(1) }}
                        className="w-full rounded-md border border-slate-200 pl-8 pr-7 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500 appearance-none bg-white text-slate-700"
                      >
                        {historyProjectOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    </div>

                    {/* Name search */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search by diagram name…"
                        value={historySearch}
                        onChange={(e) => { setHistorySearch(e.target.value); setHistoryPage(1) }}
                        className="w-full rounded-md border border-slate-200 pl-8 pr-7 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      {historySearch && (
                        <button
                          onClick={() => { setHistorySearch(""); setHistoryPage(1) }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {(historySearch || historyProjectFilter) && (
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">
                          {filteredDiagrams.length === 0
                            ? "No diagrams match"
                            : `${filteredDiagrams.length} result${filteredDiagrams.length !== 1 ? "s" : ""}`}
                        </p>
                        {(historySearch || historyProjectFilter) && (
                          <button
                            onClick={() => { setHistorySearch(""); setHistoryProjectFilter(""); setHistoryPage(1) }}
                            className="text-xs text-teal-600 hover:text-teal-800"
                          >
                            Clear all
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* List */}
                  {savedDiagrams.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-sm px-4">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-20" />
                      No diagrams generated yet.
                    </div>
                  ) : filteredDiagrams.length === 0 ? (
                    <div className="py-10 text-center text-slate-400 text-sm px-4">
                      <Search className="h-6 w-6 mx-auto mb-2 opacity-30" />
                      No diagrams match the current filters.
                    </div>
                  ) : (
                    <div className="divide-y overflow-y-auto max-h-[520px]">
                      {pagedDiagrams.map((d) => {
                        const isProject = d.scope.startsWith("project:")
                        return (
                          <div
                            key={d.id}
                            className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${viewingDiagram?.id === d.id ? "bg-teal-50" : "hover:bg-slate-50"}`}
                          >
                            <button
                              className="flex-1 text-left min-w-0"
                              onClick={() => { setViewingDiagram(d); setCurrentDiagram(null); setContextFiles(d.contextFiles ?? []); setReposScanned([]) }}
                            >
                              <p className="text-xs font-medium text-slate-700 truncate">{d.title}</p>
                              <p className="text-xs text-slate-400 mt-0.5">
                                {DIAGRAM_TYPE_LABELS[d.diagramType as DiagramType] ?? d.diagramType}
                                {" · "}
                                {isProject
                                  ? <span><FolderOpen className="inline h-3 w-3 mr-0.5" />{d.repoFullName ?? d.repoSlug}</span>
                                  : <span>{d.repoFullName ?? d.repoSlug}</span>
                                }
                              </p>
                              <p className="text-xs text-slate-400">
                                {new Date(d.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                              </p>
                              {d.threatModel && (
                                <p className="text-xs text-teal-600 mt-0.5 flex items-center gap-1 truncate">
                                  <Tag className="h-3 w-3 shrink-0" />
                                  {d.threatModel.project.name} · {d.threatModel.name}
                                </p>
                              )}
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => openTagPanel(d.id)}
                                className="p-1 rounded text-slate-400 hover:text-teal-600 hover:bg-teal-50"
                                title={d.threatModel ? "Update tag" : "Tag to threat model"}
                              >
                                <Tag className="h-3.5 w-3.5" />
                              </button>
                              {d.threatModel && (
                                <button
                                  onClick={() => handleRemoveTag(d.id)}
                                  className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50"
                                  title="Remove tag"
                                >
                                  <Link2Off className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button onClick={() => handleDownloadMd(d)} className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100" title="Download .md">
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={() => handleDelete(d.id)} disabled={deletingId === d.id} className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50" title="Delete">
                                {deletingId === d.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Pagination */}
                  {totalHistoryPages > 1 && (
                    <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 shrink-0">
                      <button
                        onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                        disabled={historyPage === 1}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Previous page"
                      >
                        <ChevronDown className="h-4 w-4 rotate-90" />
                      </button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: totalHistoryPages }, (_, i) => i + 1)
                          .filter((n) => n === 1 || n === totalHistoryPages || Math.abs(n - historyPage) <= 1)
                          .reduce<(number | "…")[]>((acc, n, idx, arr) => {
                            if (idx > 0 && n - (arr[idx - 1] as number) > 1) acc.push("…")
                            acc.push(n)
                            return acc
                          }, [])
                          .map((item, idx) =>
                            item === "…" ? (
                              <span key={`ellipsis-${idx}`} className="px-1 text-xs text-slate-400">…</span>
                            ) : (
                              <button
                                key={item}
                                onClick={() => setHistoryPage(item as number)}
                                className={`min-w-[28px] h-7 rounded text-xs font-medium transition-colors ${
                                  historyPage === item
                                    ? "bg-teal-600 text-white"
                                    : "text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                {item}
                              </button>
                            )
                          )}
                      </div>

                      <button
                        onClick={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
                        disabled={historyPage === totalHistoryPages}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Next page"
                      >
                        <ChevronDown className="h-4 w-4 -rotate-90" />
                      </button>
                    </div>
                  )}

                  {/* Page info */}
                  {filteredDiagrams.length > 0 && (
                    <p className="text-center text-xs text-slate-400 pb-2.5">
                      {(historyPage - 1) * HISTORY_PAGE_SIZE + 1}–{Math.min(historyPage * HISTORY_PAGE_SIZE, filteredDiagrams.length)} of {filteredDiagrams.length}
                    </p>
                  )}
                </div>
              )}
            </Card>
          </div>
          {/* ── Right panel: diagram viewer ── */}
          <div className="lg:col-span-2 space-y-4">
            {!activeDiagram && !generating && (
              <Card className="border-dashed">
                <CardContent className="py-20 text-center text-slate-400">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-20" />
                  <p className="text-base font-medium text-slate-500 mb-1">No diagram yet</p>
                  <p className="text-sm">
                    {git.status === "none"
                      ? "Connect GitHub, GitLab or Bitbucket in Integrations first, then select a repository."
                      : "Select a repository, choose a diagram type, then click Generate."}
                  </p>
                  {savedDiagrams.length > 0 && (
                    <p className="text-sm mt-2 text-slate-400">Or click a previous diagram on the left to view it.</p>
                  )}
                </CardContent>
              </Card>
            )}

            {generating && (
              <Card>
                <CardContent className="py-20 text-center">
                  <Loader2 className="h-10 w-10 animate-spin text-teal-500 mx-auto mb-4" />
                  <p className="text-base font-semibold text-slate-700">
                    {isProjectMode ? "Scanning all repositories…" : "Reading repository…"}
                  </p>
                  <p className="text-sm text-slate-400 mt-1">
                    {isProjectMode
                      ? `Inventorying all repos in "${projects.find((p) => p.key === selectedProjectKey)?.name ?? selectedProjectKey}" — building dependency graph — deep scanning top services — generating HLD, DFD, and LLD. This takes 60–120 seconds.`
                      : `Scanning ${repoPickerList.find((r) => r.slug === selectedRepoSlug)?.fullName ?? selectedRepoSlug} — then generating your ${DIAGRAM_TYPE_LABELS[diagramType]}.`
                    }
                  </p>
                </CardContent>
              </Card>
            )}

            {/* ── Project diagram set (HLD + DFD + LLD) ── */}
            {currentDiagramSet && !generating && (
              <div className="space-y-3">
                {/* Scan stats banner */}
                {scanStats && (
                  <div className="rounded-lg bg-teal-50 border border-teal-200 px-4 py-3 text-xs text-teal-800 flex flex-wrap gap-x-6 gap-y-1">
                    <span><strong>{scanStats.totalRepos}</strong> repos inventoried</span>
                    <span><strong>{scanStats.successCount}</strong> repos successfully scanned</span>
                    <span><strong>{scanStats.deepScannedCount}</strong> high-risk repos deep-scanned</span>
                    <span><strong>{scanStats.edgeCount}</strong> service connections discovered</span>
                  </div>
                )}

                {/* Tabs */}
                <div className="flex gap-1 border-b border-slate-200">
                  {currentDiagramSet.map((d, idx) => (
                    <button
                      key={d.id}
                      onClick={() => setActiveDiagramSetIdx(idx)}
                      className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                        activeDiagramSetIdx === idx
                          ? "border-teal-500 text-teal-700"
                          : "border-transparent text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      {DIAGRAM_TYPE_LABELS[d.diagramType as DiagramType] ?? d.diagramType}
                    </button>
                  ))}
                </div>

                {/* Active diagram card */}
                {activeDiagramSetItem && (
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="min-w-0">
                          <CardTitle className="text-base truncate">{activeDiagramSetItem.title}</CardTitle>
                          <p className="text-xs text-slate-500 mt-1">
                            <FolderOpen className="inline h-3 w-3 mr-0.5" />
                            {activeDiagramSetItem.repoFullName ?? activeDiagramSetItem.repoSlug}
                          </p>
                          {activeDiagramSetItem.threatModel && (
                            <p className="text-xs text-teal-600 mt-0.5 flex items-center gap-1">
                              <Tag className="h-3 w-3" />
                              Tagged: {activeDiagramSetItem.threatModel.project.name} · {activeDiagramSetItem.threatModel.name}
                              <button onClick={() => handleRemoveTag(activeDiagramSetItem.id)} className="ml-1 text-slate-400 hover:text-red-500" title="Remove tag">
                                <X className="h-3 w-3" />
                              </button>
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2 shrink-0 flex-wrap">
                          <Button variant="outline" size="sm" onClick={() => handleCopy(activeDiagramSetItem.mermaidCode)}>
                            {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-green-500" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
                            {copied ? "Copied!" : "Copy"}
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => handleDownloadMd(activeDiagramSetItem)}>
                            <Download className="h-3.5 w-3.5 mr-1.5" />.md
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => downloadSvg(diagramViewerRef.current, activeDiagramSetItem.title.replace(/[^a-z0-9]/gi, "-").toLowerCase())}
                          >
                            <Download className="h-3.5 w-3.5 mr-1.5" />SVG
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openTagPanel(activeDiagramSetItem.id)}>
                            <Tag className="h-3.5 w-3.5 mr-1.5" />Tag
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setModalDiagram(activeDiagramSetItem)}>
                            <Maximize2 className="h-3.5 w-3.5 mr-1.5" />Enlarge
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div ref={diagramViewerRef}>
                        <MermaidDiagram
                          code={activeDiagramSetItem.mermaidCode}
                          id={activeDiagramSetItem.id}
                          onClickEnlarge={() => setModalDiagram(activeDiagramSetItem)}
                        />
                      </div>
                      {activeDiagramSetItem.notes && (
                        <div className="rounded-md bg-blue-50 border border-blue-100 p-3 text-sm text-blue-700">
                          <p className="font-medium text-blue-800 mb-1 text-xs uppercase tracking-wide">AI Notes</p>
                          {activeDiagramSetItem.notes}
                        </div>
                      )}
                      <details className="group">
                        <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700 select-none list-none flex items-center gap-1">
                          <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                          View raw Mermaid code
                        </summary>
                        <pre className="mt-2 rounded-md bg-slate-900 text-slate-100 p-4 text-xs overflow-auto max-h-80 whitespace-pre leading-relaxed font-mono">
                          {activeDiagramSetItem.mermaidCode}
                        </pre>
                      </details>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {activeDiagram && !generating && !currentDiagramSet && (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <CardTitle className="text-base truncate">{activeDiagram.title}</CardTitle>
                      <p className="text-xs text-slate-500 mt-1">
                        {DIAGRAM_TYPE_LABELS[activeDiagram.diagramType as DiagramType] ?? activeDiagram.diagramType}
                        {" · "}
                        {activeDiagram.scope.startsWith("project:")
                          ? <span><FolderOpen className="inline h-3 w-3 mr-0.5" />Project: {activeDiagram.repoFullName ?? activeDiagram.repoSlug}</span>
                          : <span>{activeDiagram.repoFullName ?? activeDiagram.repoSlug}@{activeDiagram.branch}</span>
                        }
                      </p>
                      {activeDiagram.threatModel && (
                        <p className="text-xs text-teal-600 mt-0.5 flex items-center gap-1">
                          <Tag className="h-3 w-3" />
                          Tagged: {activeDiagram.threatModel.project.name} · {activeDiagram.threatModel.name}
                          <button onClick={() => handleRemoveTag(activeDiagram.id)} className="ml-1 text-slate-400 hover:text-red-500" title="Remove tag">
                            <X className="h-3 w-3" />
                          </button>
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0 flex-wrap">
                      <Button variant="outline" size="sm" onClick={() => handleCopy(activeDiagram.mermaidCode)}>
                        {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-green-500" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
                        {copied ? "Copied!" : "Copy Code"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDownloadMd(activeDiagram)}>
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        .md
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => downloadSvg(diagramViewerRef.current, activeSafeName)}
                        title="Download as SVG (vector, best quality)"
                      >
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        SVG
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openTagPanel(activeDiagram.id)}
                        title="Tag to a threat model"
                      >
                        <Tag className="h-3.5 w-3.5 mr-1.5" />
                        Tag
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setModalDiagram(activeDiagram)}
                        title="Enlarge"
                      >
                        <Maximize2 className="h-3.5 w-3.5 mr-1.5" />
                        Enlarge
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div ref={diagramViewerRef}>
                  <MermaidDiagram
                    code={activeDiagram.mermaidCode}
                    id={activeDiagram.id}
                    onClickEnlarge={() => setModalDiagram(activeDiagram)}
                  />
                  </div>

                  {activeDiagram.notes && (
                    <div className="rounded-md bg-blue-50 border border-blue-100 p-3 text-sm text-blue-700">
                      <p className="font-medium text-blue-800 mb-1 text-xs uppercase tracking-wide">AI Notes</p>
                      {activeDiagram.notes}
                    </div>
                  )}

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
      </div>
    </>
  )
}
