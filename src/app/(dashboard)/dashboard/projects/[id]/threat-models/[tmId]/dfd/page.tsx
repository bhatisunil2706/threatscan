"use client"

/**
 * Data-flow diagram editor.
 *
 * The team reviews the diagram built from their inputs, fixes what is wrong
 * (elements, zones, flows, what data moves where), confirms it, and then runs
 * the selected analysis engines against it.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type NodeProps,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ArrowLeft, Box, Database, User, Trash2, Save, CheckCircle2, Loader2, AlertTriangle, Plus, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  NODE_TAGS,
  type Dfd,
  type DfdFlow,
  type DfdNode,
  type DfdZone,
  type NodeKind,
  type NodeTag,
  type TrustLevel,
} from "@/lib/analysis/dfd"

// ─── Types ────────────────────────────────────────────────────────────────────

type ElementData = { el: DfdNode; zone?: DfdZone; selected?: boolean }
type ElementNode = Node<ElementData, "element">
type FlowData = { flow: DfdFlow; crosses: boolean }
type FlowEdge = Edge<FlowData>

type EngineInfo = { id: string; label: string; description: string; available: boolean }

type DfdResponse = {
  dfd: Dfd
  draft: boolean
  confirmedAt: string | null
  engines: string[]
  availableEngines: EngineInfo[]
  analysisStatus: string
}

const TRUST_STYLE: Record<TrustLevel, { border: string; bg: string; label: string }> = {
  untrusted: { border: "#dc2626", bg: "rgba(220,38,38,0.06)", label: "Untrusted" },
  semi: { border: "#d97706", bg: "rgba(217,119,6,0.06)", label: "Partly trusted" },
  trusted: { border: "#16a34a", bg: "rgba(22,163,74,0.06)", label: "Trusted" },
}

const KIND_LABEL: Record<NodeKind, string> = {
  process: "Process",
  datastore: "Data store",
  external: "External entity",
}

const TAG_LABEL: Partial<Record<NodeTag, string>> = {
  "training-data": "training data",
  "vector-store": "vector store",
  "third-party": "third party",
}

// ─── Custom node ──────────────────────────────────────────────────────────────

function ElementNodeView({ data, selected }: NodeProps<ElementNode>) {
  const { el, zone } = data
  const trust = TRUST_STYLE[zone?.trust ?? "trusted"]
  const shape =
    el.kind === "process"
      ? "rounded-full px-5"
      : el.kind === "datastore"
        ? "rounded-none border-x-0 px-4"
        : "rounded-md px-4"
  const Icon = el.kind === "process" ? Box : el.kind === "datastore" ? Database : User
  return (
    <div
      className={`min-w-[150px] max-w-[220px] border-2 py-2 text-center shadow-sm bg-[var(--bg-surface)] ${shape} ${
        selected ? "ring-2 ring-blue-500" : ""
      }`}
      style={{ borderColor: trust.border }}
      title={`${KIND_LABEL[el.kind]} in ${zone?.name ?? "unknown zone"}`}
    >
      <Handle type="target" position={Position.Left} />
      <div className="flex items-center justify-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
        <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
        <span className="truncate">{el.name}</span>
      </div>
      <div className="mt-0.5 text-[10px] text-[var(--text-muted)] truncate">
        {zone?.name ?? "?"}
        {el.internetFacing ? " · internet-facing" : ""}
      </div>
      {!!el.tags?.length && (
        <div className="mt-1 flex flex-wrap justify-center gap-1">
          {el.tags.slice(0, 4).map((t) => (
            <span key={t} className="rounded bg-[var(--bg-subtle)] px-1 text-[9px] text-[var(--text-secondary)]">
              {TAG_LABEL[t] ?? t}
            </span>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  )
}

const nodeTypes = { element: ElementNodeView }

// ─── Conversion helpers ──────────────────────────────────────────────────────

function toNodes(dfd: Dfd): ElementNode[] {
  return dfd.nodes.map((n) => ({
    id: n.id,
    type: "element",
    position: n.position ?? { x: 0, y: 0 },
    data: { el: n, zone: dfd.zones.find((z) => z.id === n.zoneId) },
  }))
}

function edgeFor(flow: DfdFlow, zoneOfNode: (id: string) => string | undefined): FlowEdge {
  const crosses = zoneOfNode(flow.from) !== zoneOfNode(flow.to)
  const danger = flow.encrypted === false || flow.authenticated === false
  return {
    id: flow.id,
    source: flow.from,
    target: flow.to,
    label: flow.label,
    data: { flow, crosses },
    markerEnd: { type: MarkerType.ArrowClosed },
    style: {
      stroke: danger ? "#dc2626" : crosses ? "#d97706" : "#64748b",
      strokeWidth: crosses ? 2 : 1.5,
      strokeDasharray: crosses ? "6 4" : undefined,
    },
    labelStyle: { fontSize: 11 },
  }
}

function toEdges(dfd: Dfd): FlowEdge[] {
  const zoneOf = (id: string) => dfd.nodes.find((n) => n.id === id)?.zoneId
  return dfd.flows.map((f) => edgeFor(f, zoneOf))
}

function newId(prefix: string, taken: Set<string>): string {
  let i = 1
  while (taken.has(`${prefix}-${i}`)) i++
  return `${prefix}-${i}`
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function DfdEditor() {
  const params = useParams<{ id: string; tmId: string }>()
  const router = useRouter()
  const projectId = params.id
  const tmId = params.tmId

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [zones, setZones] = useState<DfdZone[]>([])
  const [source, setSource] = useState<Dfd["source"]>("topology")
  const [nodes, setNodes] = useState<ElementNode[]>([])
  const [edges, setEdges] = useState<FlowEdge[]>([])
  const [draft, setDraft] = useState(true)
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null)
  const [engines, setEngines] = useState<string[]>(["STRIDE"])
  const [available, setAvailable] = useState<EngineInfo[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [analysing, setAnalysing] = useState(false)
  const [selected, setSelected] = useState<{ type: "node" | "edge"; id: string } | null>(null)
  const [showImport, setShowImport] = useState(false)

  const applyResponse = useCallback((d: Pick<DfdResponse, "dfd" | "draft" | "confirmedAt"> & Partial<DfdResponse>) => {
    setZones(d.dfd.zones)
    setSource(d.dfd.source)
    setNodes(toNodes(d.dfd))
    setEdges(toEdges(d.dfd))
    setDraft(d.draft)
    setConfirmedAt(d.confirmedAt)
    if (d.engines) setEngines(d.engines)
    if (d.availableEngines) setAvailable(d.availableEngines)
    setDirty(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/threat-models/${tmId}/dfd`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Could not load the diagram")
        if (!cancelled) applyResponse(data as DfdResponse)
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [tmId, applyResponse])

  const currentDfd = useCallback((): Dfd => {
    return {
      version: 1,
      source: source === "topology" && dirty ? "manual" : source,
      zones,
      nodes: nodes.map((n) => ({ ...n.data.el, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) } })),
      flows: edges.map((e) => e.data!.flow),
    }
  }, [source, dirty, zones, nodes, edges])

  // Keep node zone info and edge styling in sync with zone / element edits
  const refresh = useCallback((nextNodes: ElementNode[], nextEdges: FlowEdge[], nextZones = zones) => {
    const zoneById = new Map(nextZones.map((z) => [z.id, z]))
    const withZones = nextNodes.map((n) => ({ ...n, data: { ...n.data, zone: zoneById.get(n.data.el.zoneId) } }))
    const zoneOf = (id: string) => withZones.find((n) => n.id === id)?.data.el.zoneId
    setNodes(withZones)
    setEdges(nextEdges.map((e) => ({ ...edgeFor(e.data!.flow, zoneOf), selected: e.selected })))
    setDirty(true)
  }, [zones])

  const onNodesChange = useCallback((changes: NodeChange<ElementNode>[]) => {
    const meaningful = changes.some((c) => c.type === "position" || c.type === "remove")
    setNodes((ns) => applyNodeChanges(changes, ns))
    if (changes.some((c) => c.type === "remove")) {
      const removed = new Set(changes.filter((c) => c.type === "remove").map((c) => c.id))
      setEdges((es) => es.filter((e) => !removed.has(e.source) && !removed.has(e.target)))
    }
    if (meaningful) setDirty(true)
  }, [])

  const onEdgesChange = useCallback((changes: EdgeChange<FlowEdge>[]) => {
    setEdges((es) => applyEdgeChanges(changes, es))
    if (changes.some((c) => c.type === "remove")) setDirty(true)
  }, [])

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return
      const taken = new Set([...nodes.map((n) => n.id), ...edges.map((e) => e.id)])
      const flow: DfdFlow = { id: newId("f", taken), from: c.source, to: c.target, label: "data" }
      refresh(nodes, [...edges, { id: flow.id, source: flow.from, target: flow.to, data: { flow, crosses: false } }])
      setSelected({ type: "edge", id: flow.id })
    },
    [nodes, edges, refresh]
  )

  const addElement = (kind: NodeKind) => {
    const taken = new Set([...nodes.map((n) => n.id), ...edges.map((e) => e.id)])
    const zone = kind === "external" ? zones.find((z) => z.trust === "untrusted") ?? zones[0] : zones.find((z) => z.trust === "trusted") ?? zones[0]
    const el: DfdNode = {
      id: newId(kind === "process" ? "p" : kind === "datastore" ? "ds" : "ext", taken),
      name: `New ${KIND_LABEL[kind].toLowerCase()}`,
      kind,
      zoneId: zone.id,
      tags: kind === "external" ? ["third-party"] : [],
    }
    const position = { x: 80 + (nodes.length % 4) * 60, y: 80 + (nodes.length % 5) * 50 }
    refresh([...nodes, { id: el.id, type: "element", position, data: { el, zone } }], edges)
    setSelected({ type: "node", id: el.id })
  }

  const updateNode = (id: string, patch: Partial<DfdNode>) => {
    refresh(
      nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, el: { ...n.data.el, ...patch } } } : n)),
      edges
    )
  }

  const updateFlow = (id: string, patch: Partial<DfdFlow>) => {
    refresh(
      nodes,
      edges.map((e) => (e.id === id ? { ...e, data: { ...e.data!, flow: { ...e.data!.flow, ...patch } } } : e))
    )
  }

  const deleteSelected = () => {
    if (!selected) return
    if (selected.type === "node") {
      refresh(
        nodes.filter((n) => n.id !== selected.id),
        edges.filter((e) => e.source !== selected.id && e.target !== selected.id)
      )
    } else {
      refresh(nodes, edges.filter((e) => e.id !== selected.id))
    }
    setSelected(null)
  }

  const addZone = () => {
    const taken = new Set(zones.map((z) => z.id))
    const z: DfdZone = { id: newId("zone", taken), name: "New zone", trust: "trusted" }
    const next = [...zones, z]
    setZones(next)
    refresh(nodes, edges, next)
  }

  const updateZone = (id: string, patch: Partial<DfdZone>) => {
    const next = zones.map((z) => (z.id === id ? { ...z, ...patch } : z))
    setZones(next)
    refresh(nodes, edges, next)
  }

  const save = async (confirm: boolean) => {
    setSaving(true)
    setError("")
    try {
      const res = await fetch(`/api/threat-models/${tmId}/dfd`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dfd: currentDfd(), confirm, engines }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Save failed")
      applyResponse({ dfd: data.dfd, draft: data.draft, confirmedAt: data.confirmedAt })
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setSaving(false)
    }
  }

  const confirmAndAnalyse = async () => {
    if (!(await save(true))) return
    setAnalysing(true)
    try {
      const res = await fetch(`/api/threat-models/${tmId}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ engines }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail ? `${data.error} (${data.detail})` : data.error || "Analysis failed")
      router.push(`/dashboard/projects/${projectId}?model=${tmId}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setAnalysing(false)
    }
  }

  const selNode = selected?.type === "node" ? nodes.find((n) => n.id === selected.id) : undefined
  const selEdge = selected?.type === "edge" ? edges.find((e) => e.id === selected.id) : undefined
  const nodeName = (id: string) => nodes.find((n) => n.id === id)?.data.el.name ?? id

  const stats = useMemo(() => {
    const crossing = edges.filter((e) => e.data?.crosses).length
    const unencrypted = edges.filter((e) => e.data?.flow.encrypted === false).length
    return { crossing, unencrypted }
  }, [edges])

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading diagram…
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/dashboard/projects/${projectId}?model=${tmId}`}
            className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:underline"
          >
            <ArrowLeft className="mr-1 h-4 w-4" /> Back to threat model
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[var(--text-primary)]">Data-flow diagram</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {draft
              ? "Draft built from your inputs. Check every element, zone and flow, then confirm it — analysis runs against exactly this diagram."
              : `Confirmed ${confirmedAt ? new Date(confirmedAt).toLocaleString() : ""}. Editing it clears the confirmation.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}
          <Button variant="outline" size="sm" onClick={() => setShowImport((v) => !v)}>
            <Upload className="mr-2 h-4 w-4" /> Import
          </Button>
          <Button variant="outline" size="sm" onClick={() => save(false)} disabled={saving || analysing}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save draft
          </Button>
          <Button size="sm" onClick={confirmAndAnalyse} disabled={saving || analysing || nodes.length === 0}>
            {analysing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            {analysing ? "Analysing…" : "Confirm & analyse"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="mr-2 inline h-4 w-4" />
          {error}
        </div>
      )}

      {showImport && (
        <ImportPanel
          tmId={tmId}
          onImported={(d) => {
            applyResponse(d)
            setShowImport(false)
          }}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="h-[640px] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)]">
          <ReactFlow<ElementNode, FlowEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, n) => setSelected({ type: "node", id: n.id })}
            onEdgeClick={(_, e) => setSelected({ type: "edge", id: e.id })}
            onPaneClick={() => setSelected(null)}
            deleteKeyCode={null}
            fitView
          >
            <Background />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>

        <aside className="space-y-4">
          <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h2 className="text-sm font-semibold">Add element</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => addElement("process")}><Box className="mr-1 h-3.5 w-3.5" />Process</Button>
              <Button variant="outline" size="sm" onClick={() => addElement("datastore")}><Database className="mr-1 h-3.5 w-3.5" />Data store</Button>
              <Button variant="outline" size="sm" onClick={() => addElement("external")}><User className="mr-1 h-3.5 w-3.5" />External</Button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Drag from the right edge of one element to another to add a data flow. Dashed amber flows cross a trust
              boundary; red ones are unencrypted or unauthenticated. {stats.crossing} boundary crossing(s),{" "}
              {stats.unencrypted} unencrypted.
            </p>
          </section>

          {selNode && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{KIND_LABEL[selNode.data.el.kind]}</h2>
                <button onClick={deleteSelected} className="text-red-500 hover:text-red-700" title="Delete element">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <Field label="Name">
                <Input value={selNode.data.el.name} maxLength={200} onChange={(e) => updateNode(selNode.id, { name: e.target.value })} />
              </Field>
              <Field label="Type">
                <select className="form-control w-full text-sm" value={selNode.data.el.kind} onChange={(e) => updateNode(selNode.id, { kind: e.target.value as NodeKind })}>
                  {(Object.keys(KIND_LABEL) as NodeKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </Field>
              <Field label="Trust zone">
                <select className="form-control w-full text-sm" value={selNode.data.el.zoneId} onChange={(e) => updateNode(selNode.id, { zoneId: e.target.value })}>
                  {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!selNode.data.el.internetFacing} onChange={(e) => updateNode(selNode.id, { internetFacing: e.target.checked })} />
                Reachable from the internet
              </label>
              <Field label="Authentication">
                <Input value={selNode.data.el.auth ?? ""} maxLength={200} placeholder="e.g. OIDC + JWT, mTLS, none" onChange={(e) => updateNode(selNode.id, { auth: e.target.value || undefined })} />
              </Field>
              <Field label="What it does / holds">
                <textarea className="form-control w-full text-sm" rows={2} maxLength={1000} value={selNode.data.el.description ?? ""} onChange={(e) => updateNode(selNode.id, { description: e.target.value || undefined })} />
              </Field>
              <div>
                <Label className="text-xs">Tags (select privacy and AI checks)</Label>
                <div className="mt-1 flex flex-wrap gap-1">
                  {NODE_TAGS.map((t) => {
                    const on = selNode.data.el.tags?.includes(t)
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          updateNode(selNode.id, {
                            tags: on ? selNode.data.el.tags!.filter((x) => x !== t) : [...(selNode.data.el.tags ?? []), t],
                          })
                        }
                        className={`rounded-full border px-2 py-0.5 text-xs ${on ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" : "border-[var(--border)] text-[var(--text-secondary)]"}`}
                      >
                        {TAG_LABEL[t] ?? t}
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          )}

          {selEdge && selEdge.data && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Data flow</h2>
                <button onClick={deleteSelected} className="text-red-500 hover:text-red-700" title="Delete flow">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {nodeName(selEdge.source)} → {nodeName(selEdge.target)}
                {selEdge.data.crosses ? " · crosses a trust boundary" : ""}
              </p>
              <Field label="What moves">
                <Input value={selEdge.data.flow.label} maxLength={200} onChange={(e) => updateFlow(selEdge.id, { label: e.target.value })} />
              </Field>
              <Field label="Protocol">
                <Input value={selEdge.data.flow.protocol ?? ""} maxLength={200} placeholder="HTTPS, gRPC, SQL, Kafka…" onChange={(e) => updateFlow(selEdge.id, { protocol: e.target.value || undefined })} />
              </Field>
              <Field label="Data classes (comma-separated)">
                <Input
                  value={(selEdge.data.flow.data ?? []).join(", ")}
                  placeholder="PII, Credentials, Financial"
                  onChange={(e) =>
                    updateFlow(selEdge.id, {
                      data: e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20),
                    })
                  }
                />
              </Field>
              <TriState label="Encrypted in transit" value={selEdge.data.flow.encrypted} onChange={(v) => updateFlow(selEdge.id, { encrypted: v })} />
              <TriState label="Authenticated" value={selEdge.data.flow.authenticated} onChange={(v) => updateFlow(selEdge.id, { authenticated: v })} />
            </section>
          )}

          <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Trust zones</h2>
              <button onClick={addZone} className="text-xs text-blue-600 hover:underline inline-flex items-center"><Plus className="h-3 w-3 mr-0.5" />Add</button>
            </div>
            {zones.map((z) => (
              <div key={z.id} className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-sm border-2" style={{ borderColor: TRUST_STYLE[z.trust].border, background: TRUST_STYLE[z.trust].bg }} />
                <Input className="h-7 text-xs" value={z.name} maxLength={200} onChange={(e) => updateZone(z.id, { name: e.target.value })} />
                <select className="form-control h-7 w-28 text-xs" value={z.trust} onChange={(e) => updateZone(z.id, { trust: e.target.value as TrustLevel })}>
                  {(Object.keys(TRUST_STYLE) as TrustLevel[]).map((t) => <option key={t} value={t}>{TRUST_STYLE[t].label}</option>)}
                </select>
              </div>
            ))}
          </section>

          <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h2 className="text-sm font-semibold">Analysis engines</h2>
            {available.map((e) => (
              <label key={e.id} className={`flex items-start gap-2 text-sm ${e.available ? "" : "opacity-50"}`}>
                <input
                  type="checkbox"
                  className="mt-1"
                  disabled={!e.available}
                  checked={engines.includes(e.id)}
                  onChange={(ev) => {
                    setEngines((cur) => (ev.target.checked ? [...new Set([...cur, e.id])] : cur.filter((x) => x !== e.id)))
                    setDirty(true)
                  }}
                />
                <span>
                  <span className="font-medium">{e.label}</span>
                  <span className="block text-xs text-[var(--text-muted)]">{e.description}</span>
                </span>
              </label>
            ))}
          </section>
        </aside>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}

function TriState({ label, value, onChange }: { label: string; value?: boolean; onChange: (v: boolean | undefined) => void }) {
  const current = value === undefined ? "unknown" : value ? "yes" : "no"
  return (
    <div className="flex items-center justify-between text-sm">
      <span>{label}</span>
      <select
        className="form-control h-7 w-24 text-xs"
        value={current}
        onChange={(e) => onChange(e.target.value === "unknown" ? undefined : e.target.value === "yes")}
      >
        <option value="unknown">Unknown</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </div>
  )
}

/** Import infrastructure / API definitions into the diagram (phase 3 endpoint). */
function ImportPanel({ tmId, onImported }: { tmId: string; onImported: (d: DfdResponse) => void }) {
  const [kind, setKind] = useState("terraform")
  const [content, setContent] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  const submit = async () => {
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch(`/api/threat-models/${tmId}/dfd/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, content }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Import failed")
      setMsg(`Added ${data.added.nodes} element(s) and ${data.added.flows} flow(s). Review them, then confirm.`)
      onImported(data)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select className="form-control h-8 w-48 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="terraform">Terraform (.tf)</option>
          <option value="kubernetes">Kubernetes manifests (YAML)</option>
          <option value="openapi">OpenAPI spec (YAML / JSON)</option>
        </select>
        <input
          type="file"
          accept=".tf,.yaml,.yml,.json"
          className="text-sm"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) setContent((await f.text()).slice(0, 500_000))
          }}
        />
        <Button size="sm" onClick={submit} disabled={busy || !content.trim()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          Add to diagram
        </Button>
      </div>
      <textarea
        className="form-control w-full font-mono text-xs"
        rows={6}
        placeholder="…or paste the file contents here"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      {msg && <p className="text-xs text-[var(--text-secondary)]">{msg}</p>}
    </div>
  )
}

export default function DfdPage() {
  return (
    <ReactFlowProvider>
      <DfdEditor />
    </ReactFlowProvider>
  )
}
