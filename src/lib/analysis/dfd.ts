/**
 * Data-flow diagram (DFD) model.
 *
 * The DFD is what the threat library runs against: every process, data store,
 * external entity and flow is an "element", and each element type has its own
 * set of applicable threats (STRIDE-per-element, plus privacy and AI patterns
 * selected by tags). A draft is built from the threat model's topology form,
 * then a person edits and confirms it before analysis.
 */

import { z } from "zod"

// ─── Types ────────────────────────────────────────────────────────────────────

export const NODE_KINDS = ["process", "datastore", "external"] as const
export type NodeKind = (typeof NODE_KINDS)[number]

export const TRUST_LEVELS = ["untrusted", "semi", "trusted"] as const
export type TrustLevel = (typeof TRUST_LEVELS)[number]

/**
 * Tags select extra library patterns (privacy and AI engines) and sharpen
 * STRIDE ones. Keep the list small and meaningful.
 */
export const NODE_TAGS = [
  "web",          // browser-facing UI
  "mobile",       // mobile client
  "api",          // HTTP / RPC API surface
  "auth",         // identity provider or auth service
  "admin",        // privileged / back-office function
  "pii",          // stores or processes personal data
  "payment",      // card or payment data
  "secrets",      // key / secret storage
  "logging",      // logs, audit trail, monitoring
  "queue",        // message broker / event stream
  "llm",          // calls or hosts a large language model
  "agent",        // LLM agent that can take actions / call tools
  "model",        // trained ML model (hosting or training)
  "training-data",// dataset used to train / fine-tune
  "vector-store", // embeddings / RAG index
  "third-party",  // operated by someone else
] as const
export type NodeTag = (typeof NODE_TAGS)[number]

export type DfdZone = {
  id: string
  name: string
  trust: TrustLevel
}

export type DfdNode = {
  id: string
  name: string
  kind: NodeKind
  zoneId: string
  internetFacing?: boolean
  auth?: string
  description?: string
  tech?: string[]
  tags?: NodeTag[]
  position?: { x: number; y: number }
}

export type DfdFlow = {
  id: string
  from: string
  to: string
  label: string
  protocol?: string
  data?: string[]         // data classes carried, e.g. "PII", "Credentials"
  encrypted?: boolean
  authenticated?: boolean
}

export type Dfd = {
  version: 1
  source: "topology" | "manual" | "import"
  zones: DfdZone[]
  nodes: DfdNode[]
  flows: DfdFlow[]
}

// ─── Validation ───────────────────────────────────────────────────────────────

const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_.:-]+$/)
const shortText = z.string().max(200)

export const dfdSchema = z
  .object({
    version: z.literal(1),
    source: z.enum(["topology", "manual", "import"]),
    zones: z
      .array(z.object({ id, name: shortText.min(1), trust: z.enum(TRUST_LEVELS) }))
      .min(1)
      .max(20),
    nodes: z
      .array(
        z.object({
          id,
          name: shortText.min(1),
          kind: z.enum(NODE_KINDS),
          zoneId: id,
          internetFacing: z.boolean().optional(),
          auth: shortText.optional(),
          description: z.string().max(1000).optional(),
          tech: z.array(shortText).max(20).optional(),
          tags: z.array(z.enum(NODE_TAGS)).max(NODE_TAGS.length).optional(),
          position: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
        })
      )
      .max(150),
    flows: z
      .array(
        z.object({
          id,
          from: id,
          to: id,
          label: shortText,
          protocol: shortText.optional(),
          data: z.array(shortText).max(20).optional(),
          encrypted: z.boolean().optional(),
          authenticated: z.boolean().optional(),
        })
      )
      .max(400),
  })
  .superRefine((dfd, ctx) => {
    const zoneIds = new Set(dfd.zones.map((z) => z.id))
    const nodeIds = new Set<string>()
    for (const n of dfd.nodes) {
      if (nodeIds.has(n.id)) ctx.addIssue({ code: "custom", message: `Duplicate node id ${n.id}` })
      nodeIds.add(n.id)
      if (!zoneIds.has(n.zoneId)) ctx.addIssue({ code: "custom", message: `Node ${n.name} is in an unknown zone` })
    }
    const flowIds = new Set<string>()
    for (const f of dfd.flows) {
      if (flowIds.has(f.id) || nodeIds.has(f.id)) ctx.addIssue({ code: "custom", message: `Duplicate id ${f.id}` })
      flowIds.add(f.id)
      if (!nodeIds.has(f.from) || !nodeIds.has(f.to)) {
        ctx.addIssue({ code: "custom", message: `Flow "${f.label}" points at a missing element` })
      }
    }
  })

export function parseDfd(value: unknown): Dfd | null {
  const r = dfdSchema.safeParse(value)
  return r.success ? (r.data as Dfd) : null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function zoneOf(dfd: Dfd, nodeId: string): DfdZone | undefined {
  const node = dfd.nodes.find((n) => n.id === nodeId)
  return node ? dfd.zones.find((z) => z.id === node.zoneId) : undefined
}

/** A flow crosses a trust boundary when its two ends sit in different zones. */
export function crossesBoundary(dfd: Dfd, flow: DfdFlow): boolean {
  const a = zoneOf(dfd, flow.from)
  const b = zoneOf(dfd, flow.to)
  return !!a && !!b && a.id !== b.id
}

/** Trust boundaries implied by the diagram: one per pair of zones with a flow between them. */
export function trustBoundaries(dfd: Dfd): Array<{ name: string; from: string; to: string; description: string }> {
  const seen = new Map<string, { from: string; to: string; flows: string[] }>()
  for (const f of dfd.flows) {
    if (!crossesBoundary(dfd, f)) continue
    const a = zoneOf(dfd, f.from)!
    const b = zoneOf(dfd, f.to)!
    const key = [a.id, b.id].sort().join("|")
    const entry = seen.get(key) ?? { from: a.name, to: b.name, flows: [] }
    entry.flows.push(f.label || `${nodeName(dfd, f.from)} → ${nodeName(dfd, f.to)}`)
    seen.set(key, entry)
  }
  return [...seen.values()].map((b) => ({
    name: `${b.from} ↔ ${b.to}`,
    from: b.from,
    to: b.to,
    description: `Flows crossing this boundary: ${b.flows.slice(0, 8).join("; ")}${b.flows.length > 8 ? "; …" : ""}`,
  }))
}

export function nodeName(dfd: Dfd, nodeId: string): string {
  return dfd.nodes.find((n) => n.id === nodeId)?.name ?? nodeId
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "x"
  )
}

function uniqueId(base: string, taken: Set<string>): string {
  let candidate = base
  let i = 2
  while (taken.has(candidate)) candidate = `${base}-${i++}`
  taken.add(candidate)
  return candidate
}

// ─── Draft builder from the existing topology form ───────────────────────────

type TopologyService = {
  name: string
  type: string
  internetFacing: boolean
  auth: string
  description: string
}
type TopologyConnection = {
  from: string
  to: string
  protocol: string
  dataTransferred: string
  encrypted: boolean
}

export type DraftInput = {
  techStack?: string[]
  dataClassification?: string[]
  userRoles?: string[]
  externalDeps?: string[]
  networkTopology?: { services: TopologyService[]; connections: TopologyConnection[] } | null
}

const DATASTORE_TYPES = /database|cache|file storage|storage|bucket|warehouse|vector/i
const EXTERNAL_TYPES = /external api|third[- ]party|saas|identity provider/i
const QUEUE_TYPES = /message queue|queue|kafka|broker|stream/i

const LLM_RE = /\b(openai|anthropic|claude|gpt|llm|bedrock|gemini|mistral|ollama|langchain|llama ?index|vertex ai)\b/i
const AGENT_RE = /\b(agent|tool[- ]use|function[- ]calling|mcp|autonomous)\b/i
const VECTOR_RE = /\b(vector|embedding|pinecone|weaviate|qdrant|chroma|pgvector|milvus|rag)\b/i
const MODEL_RE = /\b(ml model|model serving|inference|sagemaker|tensorflow|pytorch|scikit|fine[- ]?tun)\b/i
const PII_RE = /\b(pii|personal|customer|user profile|email|phone|address|health|phi|kyc)\b/i
const PAYMENT_RE = /\b(payment|card|pan|stripe|braintree|adyen|pci)\b/i
const AUTH_RE = /\b(auth|identity|idp|oauth|oidc|saml|cognito|okta|auth0|keycloak|sso)\b/i
const ADMIN_RE = /\b(admin|back[- ]?office|internal tool|console)\b/i
const SECRETS_RE = /\b(vault|kms|secrets? manager|hsm)\b/i
const LOG_RE = /\b(log|audit|siem|monitor|elk|datadog|splunk)\b/i

function inferTags(text: string, kind: NodeKind, typeLabel: string): NodeTag[] {
  const tags = new Set<NodeTag>()
  if (/frontend|web/i.test(typeLabel)) tags.add("web")
  if (/mobile/i.test(typeLabel)) tags.add("mobile")
  if (/api|gateway|grpc|graphql/i.test(typeLabel)) tags.add("api")
  if (QUEUE_TYPES.test(typeLabel)) tags.add("queue")
  if (/identity provider/i.test(typeLabel) || AUTH_RE.test(text)) tags.add("auth")
  if (LLM_RE.test(text)) tags.add("llm")
  if (AGENT_RE.test(text) && LLM_RE.test(text)) tags.add("agent")
  if (VECTOR_RE.test(text)) tags.add("vector-store")
  if (MODEL_RE.test(text)) tags.add("model")
  if (PII_RE.test(text)) tags.add("pii")
  if (PAYMENT_RE.test(text)) tags.add("payment")
  if (ADMIN_RE.test(text)) tags.add("admin")
  if (SECRETS_RE.test(text)) tags.add("secrets")
  if (LOG_RE.test(text) && kind !== "external") tags.add("logging")
  if (kind === "external") tags.add("third-party")
  return [...tags]
}

/**
 * Build a draft DFD from a threat model's form fields. Deterministic: the same
 * input always yields the same ids and layout, so a draft can be rebuilt.
 */
export function buildDraftDfd(input: DraftInput): Dfd {
  const zones: DfdZone[] = [
    { id: "zone-internet", name: "Internet", trust: "untrusted" },
    { id: "zone-dmz", name: "Edge / DMZ", trust: "semi" },
    { id: "zone-internal", name: "Internal network", trust: "trusted" },
    { id: "zone-third-party", name: "Third parties", trust: "untrusted" },
  ]
  const taken = new Set<string>(zones.map((z) => z.id))
  const nodes: DfdNode[] = []
  const flows: DfdFlow[] = []
  const byName = new Map<string, DfdNode>()
  const dataClasses = input.dataClassification ?? []

  const services = input.networkTopology?.services ?? []
  const connections = input.networkTopology?.connections ?? []

  // Users (one external entity per role, capped so the diagram stays readable).
  // With no roles given, add a generic user only if something faces the internet —
  // an internal batch system has no human entry point to model.
  const roles = (input.userRoles ?? []).filter(Boolean).slice(0, 4)
  const anyInternetFacing = services.some((s) => s.internetFacing)
  const userNodes: DfdNode[] = (roles.length ? roles : anyInternetFacing ? ["User"] : []).map((role) => {
    const node: DfdNode = {
      id: uniqueId(`user-${slug(role)}`, taken),
      name: role,
      kind: "external",
      zoneId: "zone-internet",
      tags: ADMIN_RE.test(role) ? ["admin"] : [],
      description: "Person using the system",
    }
    return node
  })
  nodes.push(...userNodes)

  for (const s of services) {
    const text = `${s.name} ${s.type} ${s.description} ${s.auth}`
    const kind: NodeKind = EXTERNAL_TYPES.test(s.type)
      ? "external"
      : DATASTORE_TYPES.test(s.type)
        ? "datastore"
        : "process"
    const zoneId =
      kind === "external" ? "zone-third-party" : s.internetFacing ? "zone-dmz" : "zone-internal"
    const node: DfdNode = {
      id: uniqueId(`n-${slug(s.name)}`, taken),
      name: s.name,
      kind,
      zoneId,
      internetFacing: s.internetFacing,
      auth: s.auth || undefined,
      description: s.description || undefined,
      tech: [s.type],
      tags: inferTags(text, kind, s.type),
    }
    // A store holds personal data if a flow into or out of it carries personal data
    // (checked below once flows exist); a system handling PII somewhere doesn't make every store a PII store.
    nodes.push(node)
    byName.set(s.name.toLowerCase(), node)
  }

  // External dependencies not already modelled as services
  for (const dep of input.externalDeps ?? []) {
    if (!dep || byName.has(dep.toLowerCase())) continue
    const node: DfdNode = {
      id: uniqueId(`ext-${slug(dep)}`, taken),
      name: dep,
      kind: "external",
      zoneId: "zone-third-party",
      tags: inferTags(dep, "external", "External API"),
    }
    nodes.push(node)
    byName.set(dep.toLowerCase(), node)
  }

  for (const c of connections) {
    const from = byName.get(c.from.toLowerCase())
    const to = byName.get(c.to.toLowerCase())
    if (!from || !to) continue
    flows.push({
      id: uniqueId(`f-${from.id}-${to.id}`, taken),
      from: from.id,
      to: to.id,
      label: c.dataTransferred || c.protocol || "data",
      protocol: c.protocol || undefined,
      data: dataClasses.filter((d) => c.dataTransferred.toLowerCase().includes(d.toLowerCase())),
      encrypted: c.encrypted,
    })
  }

  // Stores (and caches/queues) touched by a flow carrying personal data are tagged pii
  for (const n of nodes) {
    if (n.kind !== "datastore" || n.tags?.includes("pii")) continue
    const personal = flows.some(
      (f) => (f.from === n.id || f.to === n.id) && ((f.data ?? []).some((d) => PII_RE.test(d)) || PII_RE.test(f.label))
    )
    if (personal) n.tags = [...(n.tags ?? []), "pii"]
  }

  // Users reach every internet-facing process (or the first process if none is marked)
  const entryPoints = nodes.filter((n) => n.kind === "process" && n.internetFacing)
  const targets = entryPoints.length ? entryPoints : nodes.filter((n) => n.kind === "process").slice(0, 1)
  for (const u of userNodes) {
    for (const t of targets) {
      flows.push({
        id: uniqueId(`f-${u.id}-${t.id}`, taken),
        from: u.id,
        to: t.id,
        label: "Requests",
        protocol: "HTTPS",
        encrypted: true,
        authenticated: t.auth ? !/^none$/i.test(t.auth) : undefined,
      })
    }
  }

  return layout({ version: 1, source: "topology", zones, nodes, flows })
}

/** Simple column layout by zone, used for drafts and imports without positions. */
export function layout(dfd: Dfd): Dfd {
  // Left to right: users on the internet, edge, internal, then third parties on the far right
  const rank = (z: DfdZone) =>
    z.id === "zone-third-party" || /third[- ]part/i.test(z.name) ? 3 : { untrusted: 0, semi: 1, trusted: 2 }[z.trust]
  const columns = new Map<string, number>()
  const zonesSorted = [...dfd.zones].sort((a, b) => rank(a) - rank(b))
  zonesSorted.forEach((z, i) => columns.set(z.id, i))
  const rowCount = new Map<string, number>()
  return {
    ...dfd,
    nodes: dfd.nodes.map((n) => {
      if (n.position) return n
      const col = columns.get(n.zoneId) ?? 0
      const row = rowCount.get(n.zoneId) ?? 0
      rowCount.set(n.zoneId, row + 1)
      return { ...n, position: { x: 40 + col * 300, y: 40 + row * 130 } }
    }),
  }
}

/**
 * Merge an imported partial DFD (from Terraform, Kubernetes, OpenAPI…) into an
 * existing one. Nodes match by name (case-insensitive); new ones are added.
 */
export function mergeDfd(base: Dfd, incoming: Dfd): Dfd {
  const taken = new Set<string>([
    ...base.zones.map((z) => z.id),
    ...base.nodes.map((n) => n.id),
    ...base.flows.map((f) => f.id),
  ])
  const zones = [...base.zones]
  const zoneMap = new Map<string, string>()
  for (const z of incoming.zones) {
    const existing = zones.find((b) => b.name.toLowerCase() === z.name.toLowerCase() || b.id === z.id)
    if (existing) zoneMap.set(z.id, existing.id)
    else {
      const nz = { ...z, id: uniqueId(z.id, taken) }
      zones.push(nz)
      zoneMap.set(z.id, nz.id)
    }
  }
  const nodes = [...base.nodes]
  const nodeMap = new Map<string, string>()
  for (const n of incoming.nodes) {
    const existing = nodes.find((b) => b.name.toLowerCase() === n.name.toLowerCase())
    if (existing) {
      nodeMap.set(n.id, existing.id)
      existing.tags = [...new Set([...(existing.tags ?? []), ...(n.tags ?? [])])]
      existing.tech = [...new Set([...(existing.tech ?? []), ...(n.tech ?? [])])]
      if (n.internetFacing) existing.internetFacing = true
    } else {
      const nn: DfdNode = {
        ...n,
        id: uniqueId(n.id, taken),
        zoneId: zoneMap.get(n.zoneId) ?? zones[0].id,
        position: undefined,
      }
      nodes.push(nn)
      nodeMap.set(n.id, nn.id)
    }
  }
  const flows = [...base.flows]
  for (const f of incoming.flows) {
    const from = nodeMap.get(f.from)
    const to = nodeMap.get(f.to)
    if (!from || !to) continue
    if (flows.some((b) => b.from === from && b.to === to)) continue
    flows.push({ ...f, id: uniqueId(f.id, taken), from, to })
  }
  return layout({ ...base, source: base.source === "topology" ? "import" : base.source, zones, nodes, flows })
}

/** Compact text form of the DFD for prompts. Element ids are kept so the model can cite them. */
export function describeDfd(dfd: Dfd): string {
  const zoneName = (zid: string) => dfd.zones.find((z) => z.id === zid)?.name ?? zid
  const nodeLines = dfd.nodes.map((n) => {
    const bits = [
      `[${n.id}] ${n.kind.toUpperCase()} "${n.name}"`,
      `zone=${zoneName(n.zoneId)}`,
      n.internetFacing ? "internet-facing" : "",
      n.auth ? `auth=${n.auth}` : "",
      n.tags?.length ? `tags=${n.tags.join(",")}` : "",
      n.tech?.length ? `tech=${n.tech.join(",")}` : "",
    ].filter(Boolean)
    return `- ${bits.join(" | ")}${n.description ? `\n    ${n.description.slice(0, 300)}` : ""}`
  })
  const flowLines = dfd.flows.map((f) => {
    const bits = [
      `[${f.id}] FLOW ${nodeName(dfd, f.from)} → ${nodeName(dfd, f.to)}: "${f.label}"`,
      f.protocol ? `protocol=${f.protocol}` : "",
      f.data?.length ? `data=${f.data.join(",")}` : "",
      f.encrypted === false ? "UNENCRYPTED" : f.encrypted ? "encrypted" : "",
      f.authenticated === false ? "UNAUTHENTICATED" : "",
      crossesBoundary(dfd, f) ? "CROSSES TRUST BOUNDARY" : "",
    ].filter(Boolean)
    return `- ${bits.join(" | ")}`
  })
  return `### Elements\n${nodeLines.join("\n")}\n\n### Data flows\n${flowLines.join("\n") || "(none)"}`
}
