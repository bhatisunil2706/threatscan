"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter, useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ArrowLeft, ArrowRight, Check, Loader2, Plus, X, Upload,
  FileText, Download, Network, Trash2, Lock, Unlock, Globe, Server, BookOpen, Sparkles, FileCode, GitBranch,
} from "lucide-react"

// ─── Types ───────────────────────────────────────────────────────────────────

type ServiceNode = {
  id: string
  name: string
  type: string
  internetFacing: boolean
  auth: string
  description: string
}

type ServiceConnection = {
  id: string
  from: string
  to: string
  protocol: string
  dataTransferred: string
  encrypted: boolean
}

type FormData = {
  name: string
  systemDescription: string
  prdContent: string
  prdFileName: string
  // Architecture
  architectureDiagramFile: File | null
  architectureDiagramDataUrl: string
  services: ServiceNode[]
  connections: ServiceConnection[]
  // Tech
  techStack: string[]
  dataClassification: string[]
  externalDeps: string[]
  // Security context
  userRoles: string[]
  complianceReqs: string[]
  deploymentModel: { environment: string; hosting: string; region: string }
  authMechanisms: string[]
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STEPS = [
  { id: 1, title: "Name", description: "Name this threat model" },
  { id: 2, title: "System", description: "What are we analysing?" },
  { id: 3, title: "Architecture", description: "Services, nodes & connectivity" },
  { id: 4, title: "Tech Stack", description: "Technologies & data" },
  { id: 5, title: "Security", description: "Roles, compliance & auth" },
]

const SERVICE_TYPES = [
  "Frontend", "Mobile App", "API Gateway", "REST API", "GraphQL API",
  "gRPC Service", "Background Worker", "Database", "Cache", "Message Queue",
  "CDN", "Load Balancer", "Identity Provider", "External API", "File Storage", "Other",
]

const AUTH_OPTIONS = ["None", "JWT", "OAuth 2.0", "API Key", "mTLS", "SAML", "Session Cookie", "Basic Auth", "HMAC"]
const PROTOCOLS = ["HTTPS", "HTTP", "gRPC", "WebSocket", "Kafka", "AMQP", "Redis", "SQL/TLS", "SQL", "SFTP", "Other"]
const DATA_TYPES = ["PII", "PHI", "Financial", "Credentials", "Intellectual Property", "Public Data"]
const COMPLIANCE_OPTIONS = ["PCI-DSS", "HIPAA", "SOC 2", "ISO 27001", "GDPR", "CCPA", "NIST", "None"]
const ENVIRONMENTS = ["Production", "Staging", "Development"]
const HOSTING = ["AWS", "GCP", "Azure", "On-Premises", "Hybrid", "Other"]

// ─── Example presets ──────────────────────────────────────────────────────────

const POKER_PRESET: Omit<FormData, "architectureDiagramFile" | "architectureDiagramDataUrl" | "prdContent" | "prdFileName"> = {
  name: "Online Poker Platform — Core Game Services",
  systemDescription: `ThreatScan Poker is a real-money online poker platform serving ~50,000 concurrent players across mobile and web clients.

The platform handles player authentication (email + MFA), wallet top-ups and withdrawals via Stripe, real-time Texas Hold'em game state via WebSocket, and hand-history storage for regulatory audit trails.

Anti-collusion detection runs as a background ML service that analyses hand histories and flags suspicious player patterns. A KYC (Know Your Customer) flow verifies player identity before withdrawals are permitted.

Player funds are held in a segregated wallet. All financial transactions are double-entry ledger entries in PostgreSQL. Redis is used for in-game session state (current hand, chip counts, betting round). The platform is deployed on AWS (EKS) across two availability zones.`,
  services: [
    { id: "svc-1", name: "API Gateway", type: "API Gateway", internetFacing: true, auth: "JWT", description: "Single entry point for all web and mobile client traffic. Enforces rate limiting and routes to downstream services." },
    { id: "svc-2", name: "Auth Service", type: "Identity Provider", internetFacing: false, auth: "OAuth 2.0", description: "Manages player registration, login (email+password), MFA (TOTP), session issuance, and token refresh. Issues signed JWTs." },
    { id: "svc-3", name: "Game Engine", type: "REST API", internetFacing: false, auth: "JWT", description: "Orchestrates Texas Hold'em game state: dealing cards, processing bets, determining winners. Reads/writes game state to Redis and persists completed hands to PostgreSQL." },
    { id: "svc-4", name: "Wallet Service", type: "REST API", internetFacing: false, auth: "JWT", description: "Handles all financial operations: top-up via Stripe, withdrawal to bank account, player-to-player rake deduction. All mutations are double-entry ledger writes in PostgreSQL." },
    { id: "svc-5", name: "Chat Service", type: "REST API", internetFacing: false, auth: "JWT", description: "Real-time player chat at the table. Messages stored for moderation. Connected via WebSocket to clients." },
    { id: "svc-6", name: "Anti-Cheat Engine", type: "Background Worker", internetFacing: false, auth: "mTLS", description: "Consumes completed hand events from RabbitMQ and runs ML models to detect collusion, chip-dumping, and bot behaviour. Flags accounts for review." },
    { id: "svc-7", name: "PostgreSQL", type: "Database", internetFacing: false, auth: "JWT", description: "Primary relational store for player accounts, wallet ledger, hand histories, KYC records, audit logs." },
    { id: "svc-8", name: "Redis Cache", type: "Cache", internetFacing: false, auth: "None", description: "Stores live game state (current hand, seat assignments, chip counts, betting round). High-throughput reads/writes during active hands." },
  ],
  connections: [
    { id: "con-1", from: "API Gateway", to: "Auth Service", protocol: "HTTPS", dataTransferred: "Credentials, JWT tokens", encrypted: true },
    { id: "con-2", from: "API Gateway", to: "Game Engine", protocol: "HTTPS", dataTransferred: "Game actions, hand results", encrypted: true },
    { id: "con-3", from: "API Gateway", to: "Wallet Service", protocol: "HTTPS", dataTransferred: "Financial transactions, balances", encrypted: true },
    { id: "con-4", from: "API Gateway", to: "Chat Service", protocol: "WebSocket", dataTransferred: "Chat messages", encrypted: true },
    { id: "con-5", from: "Game Engine", to: "Redis Cache", protocol: "Redis", dataTransferred: "Live game state, chip counts, betting round", encrypted: false },
    { id: "con-6", from: "Game Engine", to: "PostgreSQL", protocol: "SQL/TLS", dataTransferred: "Completed hand records, player stats", encrypted: true },
    { id: "con-7", from: "Wallet Service", to: "PostgreSQL", protocol: "SQL/TLS", dataTransferred: "Ledger entries, withdrawal records", encrypted: true },
    { id: "con-8", from: "Game Engine", to: "Anti-Cheat Engine", protocol: "AMQP", dataTransferred: "Completed hand events via RabbitMQ", encrypted: true },
    { id: "con-9", from: "Auth Service", to: "PostgreSQL", protocol: "SQL/TLS", dataTransferred: "Player accounts, session data", encrypted: true },
  ],
  techStack: ["Node.js", "React", "React Native", "PostgreSQL", "Redis", "RabbitMQ", "Stripe SDK", "Kubernetes (EKS)", "TypeScript"],
  dataClassification: ["PII", "Financial", "Credentials"],
  externalDeps: ["Stripe (payments)", "Twilio (MFA SMS)", "KYC Provider", "GeoIP", "AWS S3"],
  userRoles: ["Player", "Admin", "Support Agent", "Auditor", "Anti-Cheat Analyst"],
  complianceReqs: ["PCI-DSS", "GDPR", "SOC 2"],
  deploymentModel: { environment: "Production", hosting: "AWS", region: "eu-west-1" },
  authMechanisms: ["JWT", "OAuth 2.0", "MFA (TOTP)", "mTLS (service-to-service)"],
}

// ─── Reusable sub-components ──────────────────────────────────────────────────

function TagInput({ label, placeholder, values, onChange, hint }: {
  label: string; placeholder: string; values: string[]; onChange: (v: string[]) => void; hint?: string
}) {
  const [input, setInput] = useState("")
  const add = () => {
    const t = input.trim()
    if (t && !values.includes(t)) { onChange([...values, t]); setInput("") }
  }
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
      <div className="flex gap-2">
        <Input placeholder={placeholder} value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add() } }} />
        <Button type="button" variant="outline" size="sm" onClick={add}><Plus className="h-4 w-4" /></Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {values.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-700">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function CheckboxGroup({ label, options, selected, onChange }: {
  label: string; options: string[]; selected: string[]; onChange: (v: string[]) => void
}) {
  const toggle = (opt: string) =>
    selected.includes(opt) ? onChange(selected.filter((s) => s !== opt)) : onChange([...selected, opt])
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <button key={opt} type="button" onClick={() => toggle(opt)}
            className={`rounded-full px-3 py-1 text-sm border transition-colors ${
              selected.includes(opt) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
            }`}>
            {opt}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NewThreatModelPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const projectId = params.id

  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [showNoServicesWarning, setShowNoServicesWarning] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestError, setSuggestError] = useState("")
  const [pendingSuggestion, setPendingSuggestion] = useState<null | {
    services: ServiceNode[]
    connections: ServiceConnection[]
    techStack: string[]
    userRoles: string[]
    externalDeps: string[]
    dataClassification: string[]
    deploymentModel: { environment: string; hosting: string; region: string }
    authMechanisms: string[]
  }>(null)
  const [activeProvider, setActiveProvider] = useState<string | null>(null)
  const [prdUploading, setPrdUploading] = useState(false)
  const [prdError, setPrdError] = useState("")
  const [prdMeta, setPrdMeta] = useState<{ pages: number; charCount: number; sectionsFound: string[]; truncated: boolean } | null>(null)
  const prdInputRef = useRef<HTMLInputElement>(null)
  const diagInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState("")
  const [importSuccess, setImportSuccess] = useState("")

  // Bitbucket repo scan
  const [showRepoModal, setShowRepoModal] = useState(false)
  const [bbRepos, setBbRepos] = useState<Array<{ slug: string; fullName: string; description: string; mainBranch: string }>>([])
  const [bbReposLoading, setBbReposLoading] = useState(false)
  const [bbReposError, setBbReposError] = useState("")
  const [bbSelectedRepo, setBbSelectedRepo] = useState("")
  const [bbBranch, setBbBranch] = useState("main")
  const [bbScanning, setBbScanning] = useState(false)
  const [bbScanError, setBbScanError] = useState("")
  const [bbDeepScan, setBbDeepScan] = useState(false)
  const [bbContextFilesRead, setBbContextFilesRead] = useState<string[]>([])
  const [bbCodeContext, setBbCodeContext] = useState<string>("")
  const [bbConnected, setBbConnected] = useState<boolean | null>(null)
  // Connected Git hosts (GitHub, GitLab, Bitbucket) and the one in use
  const [gitProviders, setGitProviders] = useState<Array<{ id: string; label: string }>>([])
  const [gitProvider, setGitProvider] = useState("")

  useEffect(() => {
    fetch("/api/ai-providers").then(r => r.json()).then(d => setActiveProvider(d.active)).catch(() => {})
    fetch("/api/integrations/git")
      .then(r => r.json())
      .then((d: { providers?: Array<{ id: string; label: string }> }) => {
        const list = d.providers ?? []
        setGitProviders(list)
        setGitProvider(list[0]?.id ?? "")
        setBbConnected(list.length > 0)
      })
      .catch(() => setBbConnected(false))
  }, [])

  const [form, setForm] = useState<FormData>({
    name: "",
    systemDescription: "",
    prdContent: "",
    prdFileName: "",
    architectureDiagramFile: null,
    architectureDiagramDataUrl: "",
    services: [],
    connections: [],
    techStack: [],
    dataClassification: [],
    externalDeps: [],
    userRoles: [],
    complianceReqs: [],
    deploymentModel: { environment: "Production", hosting: "AWS", region: "" },
    authMechanisms: [],
  })

  const set = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const [showExampleConfirm, setShowExampleConfirm] = useState(false)

  const loadExample = () => {
    setForm((prev) => ({
      ...prev,
      ...POKER_PRESET,
      // keep diagram fields as-is (don't overwrite uploaded diagrams)
    }))
    setShowExampleConfirm(false)
    setStep(1)
  }

  // ── Architecture diagram ──
  const handleDiagramSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // SVG: read as text (no compression needed — already compact)
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      const reader = new FileReader()
      reader.onload = (ev) => {
        set("architectureDiagramDataUrl", ev.target?.result as string)
        set("architectureDiagramFile", file)
      }
      reader.readAsDataURL(file)
      return
    }

    // Raster images (PNG/JPEG/WEBP): compress & resize to max 1600px wide, JPEG 85%
    // This keeps the payload well under 1MB while preserving enough detail for AI vision
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new Image()
      img.onload = () => {
        const MAX_PX = 1600
        let { width, height } = img
        if (width > MAX_PX) {
          height = Math.round((height * MAX_PX) / width)
          width = MAX_PX
        } else if (height > MAX_PX) {
          width = Math.round((width * MAX_PX) / height)
          height = MAX_PX
        }
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")!
        ctx.drawImage(img, 0, 0, width, height)
        const compressed = canvas.toDataURL("image/jpeg", 0.85)
        set("architectureDiagramDataUrl", compressed)
        set("architectureDiagramFile", file)
      }
      img.src = ev.target?.result as string
    }
    reader.readAsDataURL(file)
  }

  // ── PRD upload ──
  const handlePrdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPrdUploading(true); setPrdError(""); setPrdMeta(null)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/prd/extract", { method: "POST", body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Extraction failed")
      set("prdContent", data.text)
      set("prdFileName", data.fileName)
      setPrdMeta({ pages: data.pages, charCount: data.charCount, sectionsFound: data.sectionsFound, truncated: data.truncated })
    } catch (err: unknown) {
      setPrdError((err as Error).message || "Failed to extract PDF")
    } finally {
      setPrdUploading(false)
    }
  }

  // ── Services ──
  const addService = () => {
    const svc: ServiceNode = {
      id: crypto.randomUUID(),
      name: "", type: "REST API", internetFacing: false, auth: "JWT", description: "",
    }
    set("services", [...form.services, svc])
  }

  const updateService = (id: string, patch: Partial<ServiceNode>) =>
    set("services", form.services.map(s => s.id === id ? { ...s, ...patch } : s))

  const removeService = (id: string) => {
    set("services", form.services.filter(s => s.id !== id))
    set("connections", form.connections.filter(c => {
      const svc = form.services.find(s => s.id === id)
      if (!svc) return true
      return c.from !== svc.name && c.to !== svc.name
    }))
  }

  // ── Connections ──
  const addConnection = () => {
    const conn: ServiceConnection = {
      id: crypto.randomUUID(),
      from: form.services[0]?.name || "",
      to: form.services[1]?.name || "",
      protocol: "HTTPS", dataTransferred: "", encrypted: true,
    }
    set("connections", [...form.connections, conn])
  }

  const updateConnection = (id: string, patch: Partial<ServiceConnection>) =>
    set("connections", form.connections.map(c => c.id === id ? { ...c, ...patch } : c))

  const removeConnection = (id: string) =>
    set("connections", form.connections.filter(c => c.id !== id))

  // ── Validation ──
  const validateStep = () => {
    if (step === 1 && !form.name.trim()) { setError("Please give this threat model a name."); return false }
    if (step === 2 && form.systemDescription.trim().length < 50) { setError("Please provide a detailed system description (at least 50 characters)."); return false }
    if (step === 3 && form.services.some(s => !s.name.trim())) { setError("All services must have a name."); return false }
    if (step === 4 && form.techStack.length === 0) { setError("Add at least one technology."); return false }
    if (step === 5 && form.userRoles.length === 0) { setError("Add at least one user role."); return false }
    setError(""); return true
  }

  const next = () => {
    if (!validateStep()) return
    if (step === 3 && form.services.length === 0) {
      setShowNoServicesWarning(true)
      return
    }
    setStep(s => Math.min(s + 1, 5))
  }

  // ── Submit ──
  const submit = async () => {
    if (!validateStep()) return
    setLoading(true); setError("")
    try {
      const networkTopology = form.services.length > 0
        ? {
            services: form.services.map(({ id: _id, ...s }) => s),
            connections: form.connections.map(({ id: _id, ...c }) => c),
          }
        : undefined

      const res = await fetch("/api/threat-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          name: form.name,
          systemDescription: form.systemDescription,
          techStack: form.techStack,
          dataClassification: form.dataClassification,
          userRoles: form.userRoles,
          externalDeps: form.externalDeps,
          complianceReqs: form.complianceReqs,
          deploymentModel: form.deploymentModel,
          networkTopology,
          architectureDiagram: form.architectureDiagramDataUrl || undefined,
          prdContent: form.prdContent || undefined,
          prdFileName: form.prdFileName || undefined,
          authMechanisms: form.authMechanisms.length > 0 ? form.authMechanisms : undefined,
          // Cap codeContext at 60KB — large scans can exceed 10MB body limit
          codeContext: bbCodeContext ? bbCodeContext.slice(0, 60_000) : undefined,
        }),
      })
      // Guard against empty body (e.g. gateway timeout) before calling .json()
      const text = await res.text()
      if (!text || text.trim() === "") {
        throw new Error(
          res.status === 504
            ? "The analysis timed out. Please try again — complex systems can take up to 2 minutes."
            : `Server returned an empty response (HTTP ${res.status}). Please try again.`
        )
      }
      let data: Record<string, unknown>
      try {
        data = JSON.parse(text)
      } catch {
        throw new Error(`Unexpected server response (HTTP ${res.status}). Please try again.`)
      }
      if (!res.ok) throw new Error((data.error as string) || `Analysis failed (HTTP ${res.status}).`)
      router.push(`/dashboard/projects/${projectId}`)
    } catch (err: unknown) {
      setError((err as Error).message || "Something went wrong.")
      setLoading(false)
    }
  }

  // ── File import (docker-compose / OpenAPI) ──
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportError("")
    setImportSuccess("")
    const text = await file.text()
    const name = file.name.toLowerCase()

    try {
      // Dynamically import js-yaml (available in Next.js projects via yaml or js-yaml)
      // We'll do simple parsing without external deps
      const isJson = name.endsWith(".json")
      let parsed: Record<string, unknown>

      if (isJson) {
        parsed = JSON.parse(text)
      } else {
        // Minimal YAML parser: use a dynamic import if available, else fall back to JSON parse attempt
        try {
          const yaml = await import("js-yaml")
          parsed = yaml.load(text) as Record<string, unknown>
        } catch {
          // js-yaml not available, try JSON anyway
          parsed = JSON.parse(text)
        }
      }

      const newServices: ServiceNode[] = []
      const newTechStack: string[] = []
      const newAuthMechanisms: string[] = []

      // ── docker-compose detection ──
      if (parsed.services && typeof parsed.services === "object") {
        const dcServices = parsed.services as Record<string, Record<string, unknown>>
        for (const [svcName, svcDef] of Object.entries(dcServices)) {
          const image = (svcDef.image as string | undefined) ?? ""
          const ports = (svcDef.ports as string[] | undefined) ?? []
          const isInternetFacing = ports.length > 0

          // Guess service type from image name
          let type: ServiceNode["type"] = "Other"
          const imgLower = image.toLowerCase()
          if (imgLower.includes("postgres") || imgLower.includes("mysql") || imgLower.includes("mongo")) type = "Database"
          else if (imgLower.includes("redis")) type = "Cache"
          else if (imgLower.includes("rabbitmq") || imgLower.includes("kafka")) type = "Message Queue"
          else if (imgLower.includes("nginx") || imgLower.includes("traefik") || imgLower.includes("caddy")) type = "Load Balancer"
          else if (isInternetFacing) type = "REST API"
          else type = "Background Worker"

          if (image) newTechStack.push(image.split(":")[0])

          newServices.push({
            id: crypto.randomUUID(),
            name: svcName,
            type,
            internetFacing: isInternetFacing,
            auth: "None",
            description: image ? `Docker image: ${image}` : "",
          })
        }

        setForm((prev) => ({
          ...prev,
          services: newServices,
          connections: [],
          techStack: [...new Set([...prev.techStack, ...newTechStack.filter(Boolean)])],
        }))
        setImportSuccess(`Imported ${newServices.length} services from docker-compose.`)
        return
      }

      // ── OpenAPI / Swagger detection ──
      const openapi = (parsed.openapi as string | undefined) ?? (parsed.swagger as string | undefined)
      if (openapi) {
        const info = parsed.info as Record<string, string> | undefined
        const title = info?.title ?? "API"
        const paths = parsed.paths as Record<string, unknown> | undefined
        const securitySchemes = ((parsed.components as Record<string, unknown> | undefined)?.securitySchemes ??
          (parsed.securityDefinitions as Record<string, unknown> | undefined)) as Record<string, unknown> | undefined

        // Auth mechanisms from security schemes
        if (securitySchemes) {
          for (const [schemeName, schemeDef] of Object.entries(securitySchemes)) {
            const def = schemeDef as Record<string, string>
            const desc = def.type === "oauth2" ? `OAuth 2.0 (${schemeName})`
              : def.type === "http" && def.scheme === "bearer" ? `JWT Bearer (${schemeName})`
              : def.type === "apiKey" ? `API Key (${schemeName})`
              : schemeName
            newAuthMechanisms.push(desc)
          }
        }

        // Servers as external deps hint
        const servers = (parsed.servers as Array<{ url: string }> | undefined) ?? []
        const serverUrls = servers.map((s) => s.url).filter(Boolean)

        // Count endpoints
        const endpointCount = paths ? Object.keys(paths).length : 0

        newServices.push({
          id: crypto.randomUUID(),
          name: title,
          type: "REST API",
          internetFacing: true,
          auth: newAuthMechanisms.length > 0 ? newAuthMechanisms[0].split(" ")[0] : "None",
          description: `${endpointCount} endpoints${serverUrls.length ? ` · Base: ${serverUrls[0]}` : ""}`,
        })

        setForm((prev) => ({
          ...prev,
          services: [...prev.services, ...newServices],
          authMechanisms: [...new Set([...prev.authMechanisms, ...newAuthMechanisms])],
        }))
        setImportSuccess(`Imported API "${title}" with ${endpointCount} endpoints${newAuthMechanisms.length ? ` and ${newAuthMechanisms.length} auth scheme(s)` : ""}.`)
        return
      }

      setImportError("Could not detect docker-compose or OpenAPI format. Make sure the file has a 'services' (docker-compose) or 'openapi'/'swagger' (OpenAPI) key.")
    } catch (err: unknown) {
      setImportError(`Failed to parse file: ${(err as Error).message}`)
    } finally {
      // Reset input so the same file can be re-imported
      if (importInputRef.current) importInputRef.current.value = ""
    }
  }

  // ── Bitbucket repo scan ──
  const loadRepos = async (provider: string) => {
    setBbReposLoading(true)
    setBbReposError("")
    setBbRepos([])
    setBbSelectedRepo("")
    try {
      const res = await fetch(`/api/integrations/git/${provider}/repos`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to load repos")
      const repos = (data.legacy ?? []) as Array<{ slug: string; fullName: string; description: string; mainBranch: string }>
      setBbRepos(repos)
      if (repos.length > 0) {
        setBbSelectedRepo(repos[0].slug)
        setBbBranch(repos[0].mainBranch || "main")
      }
    } catch (err: unknown) {
      setBbReposError((err as Error).message)
    } finally {
      setBbReposLoading(false)
    }
  }

  const openRepoModal = async () => {
    setShowRepoModal(true)
    setBbScanError("")
    if (bbRepos.length > 0 || !gitProvider) return // already loaded
    setBbReposLoading(true)
    setBbReposError("")
    try {
      await loadRepos(gitProvider)
    } catch (err: unknown) {
      setBbReposError((err as Error).message)
    } finally {
      setBbReposLoading(false)
    }
  }

  const handleRepoScan = async () => {
    if (!bbSelectedRepo) return
    setBbScanning(true)
    setBbScanError("")
    try {
      const res = await fetch(`/api/integrations/git/${gitProvider}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: bbSelectedRepo, branch: bbBranch, deepScan: bbDeepScan }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Scan failed")
      const s = data.scan
      const services = (s.services ?? []).map((svc: Omit<ServiceNode, "id">) => ({ ...svc, id: crypto.randomUUID() }))
      const connections = (s.connections ?? []).map((c: Omit<ServiceConnection, "id">) => ({ ...c, id: crypto.randomUUID() }))

      // Store deep scan context
      if (s.codeContext) setBbCodeContext(s.codeContext)
      if (s.contextFilesRead?.length) setBbContextFilesRead(s.contextFilesRead)

      // Auto-fill system description from README if present and field is empty
      if (s.readmeContent && !form.systemDescription.trim()) {
        set("systemDescription", s.readmeContent.slice(0, 4000))
      }

      setShowRepoModal(false)
      setPendingSuggestion({
        services,
        connections,
        techStack: s.techStack ?? [],
        userRoles: [],
        externalDeps: s.externalDeps ?? [],
        dataClassification: s.dataClassification ?? [],
        deploymentModel: s.deploymentModel ?? form.deploymentModel,
        authMechanisms: s.authMechanisms ?? [],
      })
    } catch (err: unknown) {
      setBbScanError((err as Error).message || "Scan failed")
    } finally {
      setBbScanning(false)
    }
  }

  const handleAISuggest = async () => {
    if (!form.systemDescription.trim()) {
      setSuggestError("Please fill in a system description (Step 2) before using AI Suggest.")
      return
    }
    setSuggesting(true)
    setSuggestError("")
    try {
      const res = await fetch("/api/threat-models/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemDescription: form.systemDescription,
          techStack: form.techStack.length > 0 ? form.techStack : undefined,
          userRoles: form.userRoles.length > 0 ? form.userRoles : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Suggestion failed")
      const s = data.suggestion
      // Attach client-side IDs
      const services = (s.services ?? []).map((svc: Omit<ServiceNode, "id">) => ({ ...svc, id: crypto.randomUUID() }))
      const connections = (s.connections ?? []).map((c: Omit<ServiceConnection, "id">) => ({ ...c, id: crypto.randomUUID() }))
      setPendingSuggestion({
        services,
        connections,
        techStack: s.techStack ?? [],
        userRoles: s.userRoles ?? [],
        externalDeps: s.externalDeps ?? [],
        dataClassification: s.dataClassification ?? [],
        deploymentModel: s.deploymentModel ?? form.deploymentModel,
        authMechanisms: s.authMechanisms ?? [],
      })
    } catch (err: unknown) {
      setSuggestError((err as Error).message || "AI suggestion failed")
    } finally {
      setSuggesting(false)
    }
  }

  const acceptSuggestion = () => {
    if (!pendingSuggestion) return
    setForm((prev) => ({
      ...prev,
      services: pendingSuggestion.services,
      connections: pendingSuggestion.connections,
      techStack: pendingSuggestion.techStack.length > 0 ? pendingSuggestion.techStack : prev.techStack,
      userRoles: pendingSuggestion.userRoles.length > 0 ? pendingSuggestion.userRoles : prev.userRoles,
      externalDeps: pendingSuggestion.externalDeps.length > 0 ? pendingSuggestion.externalDeps : prev.externalDeps,
      dataClassification: pendingSuggestion.dataClassification.length > 0 ? pendingSuggestion.dataClassification : prev.dataClassification,
      deploymentModel: pendingSuggestion.deploymentModel,
      authMechanisms: pendingSuggestion.authMechanisms.length > 0 ? pendingSuggestion.authMechanisms : prev.authMechanisms,
    }))
    setPendingSuggestion(null)
  }

  const serviceNames = form.services.map(s => s.name).filter(Boolean)

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <button onClick={() => router.push(`/dashboard/projects/${projectId}`)}
          className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Project
        </button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold">New Threat Model</h2>
            <p className="text-slate-500">The more detail you provide, the more specific and actionable the AI analysis will be.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 mt-1"
            onClick={() => setShowExampleConfirm(true)}
          >
            <BookOpen className="h-4 w-4 mr-1.5" />
            Load Example
          </Button>
        </div>
      </div>

      {/* Load example confirmation dialog */}
      {showExampleConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Load Example?</h3>
            <p className="text-sm text-slate-600">
              This will replace all current inputs with a fully filled-in <strong>Online Poker Platform</strong> example — so you can see exactly what good threat model input looks like.
            </p>
            <p className="text-xs text-slate-400">Your uploaded architecture diagram (if any) will not be affected.</p>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowExampleConfirm(false)}>Cancel</Button>
              <Button size="sm" onClick={loadExample}>
                <BookOpen className="h-4 w-4 mr-1.5" />
                Load Poker Example
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* No-services warning dialog */}
      {showNoServicesWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-yellow-100 p-1.5 shrink-0">
                <svg className="h-4 w-4 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">No services mapped</h3>
                <p className="text-sm text-slate-600 mt-1">
                  You haven&apos;t mapped any services — the AI will produce generic threats. Add at least your frontend and backend for best results.
                </p>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowNoServicesWarning(false)}>Go back</Button>
              <Button size="sm" variant="secondary" onClick={() => { setShowNoServicesWarning(false); setStep(s => Math.min(s + 1, 5)) }}>
                Continue anyway
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* AI Suggestion review dialog */}
      {pendingSuggestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-lg w-full mx-4 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-blue-600" />
              <h3 className="text-base font-semibold text-slate-900">AI Topology Suggestion</h3>
            </div>
            <p className="text-sm text-slate-600">
              Review the suggested topology below. Accepting will replace your current services and connections, and pre-fill tech stack, roles, and auth mechanisms.
            </p>
            <div className="space-y-3 text-sm">
              <div>
                <p className="font-medium text-slate-700 mb-1">Services ({pendingSuggestion.services.length})</p>
                <ul className="space-y-1">
                  {pendingSuggestion.services.map((s) => (
                    <li key={s.id} className="flex items-start gap-2 text-xs text-slate-600">
                      <span className={`mt-0.5 h-1.5 w-1.5 rounded-full shrink-0 ${s.internetFacing ? "bg-orange-400" : "bg-slate-400"}`} />
                      <span><strong>{s.name}</strong> [{s.type}] — {s.description}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {pendingSuggestion.connections.length > 0 && (
                <div>
                  <p className="font-medium text-slate-700 mb-1">Connections ({pendingSuggestion.connections.length})</p>
                  <ul className="space-y-1">
                    {pendingSuggestion.connections.map((c) => (
                      <li key={c.id} className="text-xs text-slate-600">
                        {c.from} → {c.to} [{c.protocol}]{!c.encrypted && <span className="text-red-500 font-medium"> ⚠ unencrypted</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {pendingSuggestion.techStack.length > 0 && (
                <p className="text-xs text-slate-600"><strong>Tech Stack:</strong> {pendingSuggestion.techStack.join(", ")}</p>
              )}
              {pendingSuggestion.authMechanisms.length > 0 && (
                <p className="text-xs text-slate-600"><strong>Auth Mechanisms:</strong> {pendingSuggestion.authMechanisms.join(", ")}</p>
              )}
            </div>
            <div className="flex gap-3 justify-end pt-2 border-t">
              <Button variant="outline" size="sm" onClick={() => setPendingSuggestion(null)}>Discard</Button>
              <Button size="sm" onClick={acceptSuggestion}>
                <Check className="h-4 w-4 mr-1.5" />
                Accept &amp; Apply
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bitbucket repo picker modal */}
      {showRepoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full mx-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitBranch className="h-5 w-5 text-teal-600" />
                <h3 className="text-base font-semibold text-slate-900">Scan Repository</h3>
                {gitProviders.length > 1 && (
                  <select
                    value={gitProvider}
                    onChange={(e) => { setGitProvider(e.target.value); loadRepos(e.target.value) }}
                    className="ml-2 rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                    aria-label="Git host"
                  >
                    {gitProviders.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                )}
              </div>
              <button onClick={() => setShowRepoModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            {bbReposLoading && (
              <div className="flex items-center gap-2 text-sm text-slate-500 py-4 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading repositories…
              </div>
            )}

            {bbReposError && (
              <p className="text-sm text-red-600">{bbReposError}</p>
            )}

            {!bbReposLoading && bbRepos.length > 0 && (
              <RepoPickerBody
                repos={bbRepos}
                selectedRepo={bbSelectedRepo}
                branch={bbBranch}
                onSelectRepo={(slug, branch) => { setBbSelectedRepo(slug); setBbBranch(branch) }}
                onBranchChange={setBbBranch}
                scanError={bbScanError}
                deepScan={bbDeepScan}
                onDeepScanChange={setBbDeepScan}
              />
            )}

            {!bbReposLoading && bbRepos.length === 0 && !bbReposError && (
              <p className="text-sm text-slate-500">No repositories found in this workspace.</p>
            )}

            <div className="flex gap-3 justify-end pt-2 border-t">
              <Button variant="outline" size="sm" onClick={() => setShowRepoModal(false)}>Cancel</Button>
              <Button size="sm" onClick={handleRepoScan}
                disabled={bbScanning || !bbSelectedRepo || bbReposLoading}>
                {bbScanning
                  ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" />Scanning…</>
                  : <><GitBranch className="h-4 w-4 mr-1.5" />Scan Repository</>}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1">
        {STEPS.map((s, i) => (
          <div key={s.id} className="flex items-center gap-1 flex-1">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium transition-colors ${
              step > s.id ? "bg-blue-600 text-white" :
              step === s.id ? "bg-blue-100 text-blue-700 border-2 border-blue-600" :
              "bg-slate-100 text-slate-400"
            }`}>
              {step > s.id ? <Check className="h-3.5 w-3.5" /> : s.id}
            </div>
            <div className="hidden sm:block">
              <p className={`text-xs font-medium ${step === s.id ? "text-blue-700" : "text-slate-400"}`}>{s.title}</p>
            </div>
            {i < STEPS.length - 1 && <div className={`h-0.5 flex-1 ${step > s.id ? "bg-blue-600" : "bg-slate-200"}`} />}
          </div>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{STEPS[step - 1].title}</CardTitle>
          <CardDescription>{STEPS[step - 1].description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>}

          {/* ── Step 1: Name ── */}
          {step === 1 && (
            <>
              <div className="space-y-2">
                <Label htmlFor="tmname">Threat Model Name *</Label>
                <Input id="tmname" placeholder="e.g. Initial Analysis, v2 Apple Pay, Q3 Security Review"
                  value={form.name} onChange={(e) => set("name", e.target.value)} />
                <p className="text-xs text-slate-400">A descriptive name helps identify this analysis in the project history.</p>
              </div>
              {!activeProvider && (
                <div className="rounded-md bg-yellow-50 border border-yellow-200 p-3 text-sm text-yellow-700">
                  No AI provider configured. Go to{" "}
                  <a href="/dashboard/settings" className="underline font-medium">Settings</a>{" "}
                  to add a GitHub Copilot, OpenAI, or Anthropic key.
                </div>
              )}
            </>
          )}

          {/* ── Step 2: System Description ── */}
          {step === 2 && (
            <>
              <div className="space-y-2">
                <Label htmlFor="sysDesc">System Description *</Label>
                <p className="text-xs text-slate-500">
                  Be specific — describe the purpose, main workflows, sensitive data handled, authentication approach, and any known security constraints.
                  Think: <em>what would a new engineer need to know to understand the security implications?</em>
                </p>
                <textarea id="sysDesc" rows={9}
                  placeholder={`Example:\n"A payment processing microservice that handles card-not-present transactions for e-commerce merchants. Cardholders submit payment forms to a React frontend, which calls a Node.js REST API behind an API Gateway. The API tokenises card data via Stripe before it touches our systems. A PostgreSQL database stores order records and tokenised payment methods. A background worker sends webhook notifications to merchants. PCI-DSS Level 1 compliance is required."`}
                  value={form.systemDescription}
                  onChange={(e) => set("systemDescription", e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-400">{form.systemDescription.length} chars (50 minimum)</p>
              </div>

              {/* PRD Upload */}
              <div className="space-y-2">
                <Label>PRD / Requirements Document (Optional)</Label>
                <p className="text-xs text-slate-500">Upload a PDF — the AI will find requirement-level threats like missing controls and unsafe data flows.</p>
                <div className="flex gap-2 items-center">
                  <Button type="button" variant="outline" size="sm" onClick={() => prdInputRef.current?.click()} disabled={prdUploading}>
                    {prdUploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                    {prdUploading ? "Extracting..." : "Upload PDF"}
                  </Button>
                  <a href="/templates/threatscan-prd-template.md" download>
                    <Button type="button" variant="ghost" size="sm"><Download className="h-4 w-4 mr-1" />Template</Button>
                  </a>
                  <input ref={prdInputRef} type="file" accept=".pdf" className="hidden" onChange={handlePrdUpload} />
                </div>
                {prdError && <p className="text-sm text-red-500">{prdError}</p>}
                {prdMeta && (
                  <div className="rounded-md bg-green-50 border border-green-200 p-3 text-sm text-green-700 flex items-start gap-2">
                    <FileText className="h-4 w-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">{form.prdFileName}</p>
                      <p className="text-xs mt-0.5">{prdMeta.pages} pages · {prdMeta.charCount.toLocaleString()} chars extracted
                        {prdMeta.truncated && " (truncated to 40k)"}</p>
                      {prdMeta.sectionsFound.length > 0 && (
                        <p className="text-xs mt-0.5">Sections: {prdMeta.sectionsFound.join(", ")}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── Step 3: Architecture ── */}
          {step === 3 && (
            <div className="space-y-6">

              {/* Architecture Diagram Upload */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Network className="h-4 w-4 text-blue-600" /> Architecture Diagram (Recommended)</Label>
                <p className="text-xs text-slate-500">
                  Upload a system architecture diagram (PNG, JPG, WebP). The AI will analyse it with computer vision to identify components, network zones, trust boundaries, and attack surfaces — significantly improving threat quality.
                </p>
                <div className="flex gap-2 items-center">
                  <Button type="button" variant="outline" size="sm" onClick={() => diagInputRef.current?.click()}>
                    <Upload className="h-4 w-4 mr-2" />
                    {form.architectureDiagramFile ? "Replace Diagram" : "Upload Diagram"}
                  </Button>
                  <input ref={diagInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" className="hidden" onChange={handleDiagramSelect} />
                  {form.architectureDiagramFile && (
                    <span className="text-xs text-green-600 font-medium">{form.architectureDiagramFile.name}</span>
                  )}
                </div>
                {form.architectureDiagramDataUrl && (
                  <div className="mt-2 rounded-lg border overflow-hidden max-h-56">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={form.architectureDiagramDataUrl} alt="Architecture preview" className="max-h-56 object-contain w-full bg-slate-50" />
                  </div>
                )}
              </div>

              {/* Services / Nodes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="flex items-center gap-2"><Server className="h-4 w-4 text-slate-600" /> Services & Nodes</Label>
                    <p className="text-xs text-slate-500 mt-0.5">List every component in your system. The AI will analyse threats per service.</p>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => importInputRef.current?.click()}>
                      <FileCode className="h-4 w-4 mr-1" /> Import File
                    </Button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".yml,.yaml,.json"
                      className="hidden"
                      onChange={handleFileImport}
                    />
                    <Button
                      type="button" size="sm" variant="outline"
                      onClick={openRepoModal}
                      disabled={bbConnected === false}
                      title={bbConnected === false ? "No Git host connected — configure GitHub, GitLab or Bitbucket in Integrations" : "Scan a repository"}
                    >
                      <GitBranch className="h-4 w-4 mr-1" />
                      {bbConnected === false ? "Scan Repo (not connected)" : "Scan Repo"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={handleAISuggest} disabled={suggesting || !activeProvider}>
                      {suggesting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
                      {suggesting ? "Thinking…" : "AI Suggest"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={addService}>
                      <Plus className="h-4 w-4 mr-1" /> Add Service
                    </Button>
                  </div>
                </div>

                {suggestError && <p className="text-sm text-red-500">{suggestError}</p>}
                {importError && <p className="text-sm text-red-500">{importError}</p>}
                {importSuccess && <p className="text-sm text-green-600">{importSuccess}</p>}

                {form.services.length === 0 && (
                  <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-400 text-sm">
                    No services added yet. Click &quot;Add Service&quot; to map your components.
                  </div>
                )}

                {form.services.map((svc) => (
                  <div key={svc.id} className="rounded-lg border p-4 space-y-3 bg-slate-50/50">
                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-4 space-y-1">
                        <Label className="text-xs">Service Name *</Label>
                        <Input value={svc.name} onChange={(e) => updateService(svc.id, { name: e.target.value })}
                          placeholder="e.g. Payment API" className="h-8 text-sm" />
                      </div>
                      <div className="col-span-3 space-y-1">
                        <Label className="text-xs">Type</Label>
                        <select value={svc.type} onChange={(e) => updateService(svc.id, { type: e.target.value })}
                          className="w-full rounded-md border border-slate-300 p-1.5 text-sm">
                          {SERVICE_TYPES.map(t => <option key={t}>{t}</option>)}
                        </select>
                      </div>
                      <div className="col-span-3 space-y-1">
                        <Label className="text-xs">Auth Mechanism</Label>
                        <select value={svc.auth} onChange={(e) => updateService(svc.id, { auth: e.target.value })}
                          className="w-full rounded-md border border-slate-300 p-1.5 text-sm">
                          {AUTH_OPTIONS.map(a => <option key={a}>{a}</option>)}
                        </select>
                      </div>
                      <div className="col-span-2 space-y-1">
                        <Label className="text-xs">Exposure</Label>
                        <button type="button"
                          onClick={() => updateService(svc.id, { internetFacing: !svc.internetFacing })}
                          className={`w-full h-8 rounded-md border text-xs font-medium flex items-center justify-center gap-1 transition-colors ${
                            svc.internetFacing ? "bg-orange-50 border-orange-300 text-orange-700" : "bg-slate-50 border-slate-300 text-slate-600"
                          }`}>
                          {svc.internetFacing ? <><Globe className="h-3 w-3" />Public</> : <><Server className="h-3 w-3" />Internal</>}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-11 space-y-1">
                        <Label className="text-xs">What does it do / what data does it hold?</Label>
                        <Input value={svc.description} onChange={(e) => updateService(svc.id, { description: e.target.value })}
                          placeholder="e.g. Processes card payments, stores tokenised card data and order history in PostgreSQL"
                          className="h-8 text-sm" />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button type="button" onClick={() => removeService(svc.id)} className="text-red-400 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Connections */}
              {form.services.length >= 2 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Connections</Label>
                      <p className="text-xs text-slate-500 mt-0.5">Map how services communicate. Unencrypted connections will be flagged as high-priority threats.</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={addConnection}>
                      <Plus className="h-4 w-4 mr-1" /> Add Connection
                    </Button>
                  </div>

                  {form.connections.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-slate-400 text-sm">
                      No connections mapped. Add connections to identify data flow threats.
                    </div>
                  )}

                  {form.connections.map((conn) => (
                    <div key={conn.id} className="rounded-lg border p-3 bg-slate-50/50">
                      <div className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-3 space-y-1">
                          <Label className="text-xs">From</Label>
                          <select value={conn.from} onChange={(e) => updateConnection(conn.id, { from: e.target.value })}
                            className="w-full rounded-md border border-slate-300 p-1.5 text-sm">
                            <option value="">Select...</option>
                            {serviceNames.map(n => <option key={n}>{n}</option>)}
                          </select>
                        </div>
                        <div className="col-span-3 space-y-1">
                          <Label className="text-xs">To</Label>
                          <select value={conn.to} onChange={(e) => updateConnection(conn.id, { to: e.target.value })}
                            className="w-full rounded-md border border-slate-300 p-1.5 text-sm">
                            <option value="">Select...</option>
                            {serviceNames.map(n => <option key={n}>{n}</option>)}
                          </select>
                        </div>
                        <div className="col-span-2 space-y-1">
                          <Label className="text-xs">Protocol</Label>
                          <select value={conn.protocol} onChange={(e) => updateConnection(conn.id, { protocol: e.target.value })}
                            className="w-full rounded-md border border-slate-300 p-1.5 text-sm">
                            {PROTOCOLS.map(p => <option key={p}>{p}</option>)}
                          </select>
                        </div>
                        <div className="col-span-3 space-y-1">
                          <Label className="text-xs">Data Transferred</Label>
                          <Input value={conn.dataTransferred} onChange={(e) => updateConnection(conn.id, { dataTransferred: e.target.value })}
                            placeholder="e.g. Card token, user ID" className="h-8 text-sm" />
                        </div>
                        <div className="col-span-1 flex items-center gap-1">
                          <button type="button"
                            onClick={() => updateConnection(conn.id, { encrypted: !conn.encrypted })}
                            title={conn.encrypted ? "Encrypted" : "NOT encrypted — click to toggle"}
                            className={`p-1.5 rounded border transition-colors ${conn.encrypted ? "text-green-600 border-green-300 bg-green-50" : "text-red-600 border-red-300 bg-red-50"}`}>
                            {conn.encrypted ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                          </button>
                          <button type="button" onClick={() => removeConnection(conn.id)} className="text-slate-400 hover:text-red-500">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Step 4: Tech Stack ── */}
          {step === 4 && (
            <>
              <TagInput label="Tech Stack *" placeholder="e.g. React, Node.js, PostgreSQL, Redis (press Enter)"
                values={form.techStack} onChange={(v) => set("techStack", v)}
                hint="Include frameworks, languages, databases, caches, queues, and cloud services." />
              <CheckboxGroup label="Data Classification — what sensitive data does this system handle?"
                options={DATA_TYPES} selected={form.dataClassification} onChange={(v) => set("dataClassification", v)} />
              <TagInput label="External Dependencies / Third-party Integrations"
                placeholder="e.g. Stripe, Auth0, Twilio, SendGrid"
                values={form.externalDeps} onChange={(v) => set("externalDeps", v)}
                hint="Any third-party SaaS, payment processors, identity providers, or external APIs." />
            </>
          )}

          {/* ── Step 5: Security Context ── */}
          {step === 5 && (
            <>
              <TagInput label="User Roles *" placeholder="e.g. Admin, Customer, Support Agent, API Client"
                values={form.userRoles} onChange={(v) => set("userRoles", v)}
                hint="List every role that interacts with the system — internal and external." />
              <TagInput label="Authentication Mechanisms in Use"
                placeholder="e.g. JWT RS256, OAuth 2.0 PKCE, API Key, mTLS"
                values={form.authMechanisms} onChange={(v) => set("authMechanisms", v)}
                hint="Be specific — name the actual scheme and algorithm (e.g. JWT HS256 vs RS256 matters)." />
              <CheckboxGroup label="Compliance Requirements"
                options={COMPLIANCE_OPTIONS} selected={form.complianceReqs} onChange={(v) => set("complianceReqs", v)} />
              <div className="space-y-2">
                <Label>Deployment Model</Label>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs text-slate-500 mb-1 block">Environment</Label>
                    <select value={form.deploymentModel.environment}
                      onChange={(e) => set("deploymentModel", { ...form.deploymentModel, environment: e.target.value })}
                      className="w-full rounded-md border border-slate-300 p-2 text-sm">
                      {ENVIRONMENTS.map(e => <option key={e}>{e}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs text-slate-500 mb-1 block">Hosting</Label>
                    <select value={form.deploymentModel.hosting}
                      onChange={(e) => set("deploymentModel", { ...form.deploymentModel, hosting: e.target.value })}
                      className="w-full rounded-md border border-slate-300 p-2 text-sm">
                      {HOSTING.map(h => <option key={h}>{h}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs text-slate-500 mb-1 block">Region</Label>
                    <Input placeholder="e.g. us-east-1"
                      value={form.deploymentModel.region}
                      onChange={(e) => set("deploymentModel", { ...form.deploymentModel, region: e.target.value })} />
                  </div>
                </div>
              </div>

              {/* Summary of what will be analysed */}
              <div className="rounded-lg bg-blue-50 border border-blue-100 p-4 space-y-2 text-sm">
                <p className="font-medium text-blue-800">Analysis summary</p>
                <ul className="space-y-1 text-blue-700 text-xs">
                  <li>• <strong>{form.services.length}</strong> services mapped · <strong>{form.connections.length}</strong> connections · {form.connections.filter(c => !c.encrypted).length > 0 && <span className="text-red-600 font-semibold">{form.connections.filter(c => !c.encrypted).length} unencrypted ⚠</span>}{form.connections.filter(c => !c.encrypted).length === 0 && "all encrypted"}</li>
                  <li>• Tech stack: {form.techStack.length > 0 ? form.techStack.join(", ") : "not specified"}</li>
                  <li>• Data: {form.dataClassification.length > 0 ? form.dataClassification.join(", ") : "none classified"}</li>
                  <li>• Compliance: {form.complianceReqs.length > 0 ? form.complianceReqs.join(", ") : "none"}</li>
                  {form.architectureDiagramFile && <li>• Architecture diagram: <span className="text-green-700 font-medium">uploaded ✓</span></li>}
                  {form.prdFileName && <li>• PRD: <span className="text-green-700 font-medium">{form.prdFileName} ✓</span></li>}
                </ul>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => step === 1 ? router.push(`/dashboard/projects/${projectId}`) : setStep(s => s - 1)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {step === 1 ? "Cancel" : "Back"}
        </Button>
        {step < 5 ? (
          <Button onClick={next}>
            Next <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={submit} disabled={loading || !activeProvider}>
            {loading
              ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Running STRIDE Analysis…</>
              : "Run STRIDE Analysis"}
          </Button>
        )}
      </div>
    </div>
  )
}

// ─── Bitbucket repo picker (searchable list) ──────────────────────────────────

function RepoPickerBody({
  repos, selectedRepo, branch, onSelectRepo, onBranchChange, scanError,
  deepScan, onDeepScanChange,
}: {
  repos: Array<{ slug: string; fullName: string; description: string; mainBranch: string }>
  selectedRepo: string
  branch: string
  onSelectRepo: (slug: string, branch: string) => void
  onBranchChange: (branch: string) => void
  scanError: string
  deepScan: boolean
  onDeepScanChange: (v: boolean) => void
}) {
  const [search, setSearch] = useState("")
  const filtered = repos.filter(r =>
    r.fullName.toLowerCase().includes(search.toLowerCase()) ||
    r.slug.toLowerCase().includes(search.toLowerCase()) ||
    r.description.toLowerCase().includes(search.toLowerCase())
  )
  const selectedMeta = repos.find(r => r.slug === selectedRepo)

  return (
    <div className="space-y-3">
      {/* Search */}
      <div className="relative">
        <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
        </svg>
        <input
          type="text"
          placeholder={`Search ${repos.length} repositories…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-md border border-slate-300 pl-8 pr-8 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          autoFocus
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Scrollable repo list */}
      <div className="border rounded-md overflow-hidden">
        <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              No repositories match &ldquo;{search}&rdquo;
            </div>
          ) : (
            filtered.map(r => (
              <button
                key={r.slug}
                type="button"
                onClick={() => onSelectRepo(r.slug, r.mainBranch || "main")}
                className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors ${
                  selectedRepo === r.slug
                    ? "bg-teal-50 border-l-2 border-teal-500"
                    : "hover:bg-slate-50 border-l-2 border-transparent"
                }`}
              >
                <GitBranch className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${selectedRepo === r.slug ? "text-teal-600" : "text-slate-400"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium truncate ${selectedRepo === r.slug ? "text-teal-800" : "text-slate-700"}`}>
                    {r.fullName}
                  </p>
                  {r.description && (
                    <p className="text-xs text-slate-400 truncate">{r.description}</p>
                  )}
                </div>
                {selectedRepo === r.slug && (
                  <Check className="h-3.5 w-3.5 text-teal-600 shrink-0 mt-0.5" />
                )}
              </button>
            ))
          )}
        </div>
        <div className="px-3 py-1.5 bg-slate-50 border-t text-xs text-slate-400">
          {filtered.length === repos.length
            ? `${repos.length} repositories`
            : `${filtered.length} of ${repos.length} matching "${search}"`}
        </div>
      </div>

      {/* Selected repo + branch */}
      {selectedMeta && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-800 truncate">{selectedMeta.fullName}</p>
            {selectedMeta.description && <p className="text-xs text-teal-500 truncate">{selectedMeta.description}</p>}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <GitBranch className="h-3 w-3 text-teal-500" />
            <input
              value={branch}
              onChange={(e) => onBranchChange(e.target.value)}
              placeholder="main"
              className="w-24 rounded border border-teal-300 bg-white px-2 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        </div>
      )}

      {/* Files scanned + Deep Scan toggle */}
      <div className="rounded-md bg-slate-50 border p-3 text-xs text-slate-500 space-y-2">
        <p className="font-medium text-slate-600">Standard scan files:</p>
        <p>package.json · requirements.txt · go.mod · Dockerfile · docker-compose.yml · .env.example · *.tf</p>
        <p className="text-slate-400">Monorepo subdirs (apps/, services/, packages/) detected automatically.</p>
        <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-slate-200">
          <div
            role="switch"
            aria-checked={deepScan}
            onClick={() => onDeepScanChange(!deepScan)}
            className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors focus:outline-none ${deepScan ? "bg-teal-500" : "bg-slate-300"}`}
          >
            <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${deepScan ? "translate-x-4" : "translate-x-0.5"}`} />
          </div>
          <span className="text-slate-700 font-medium">Deep Scan</span>
          <span className="text-slate-400">(also reads routes, auth middleware, DB models, config files)</span>
        </label>
        {deepScan && (
          <p className="text-teal-600 text-xs">
            Deep Scan enriches the AI prompt with your actual API surface, auth patterns, and data models — producing more specific, grounded threats. Scan may take a few extra seconds.
          </p>
        )}
      </div>

      {scanError && <p className="text-sm text-red-600">{scanError}</p>}
    </div>
  )
}
