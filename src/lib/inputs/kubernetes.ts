/**
 * Kubernetes manifests → partial DFD.
 *
 * Workloads become processes (or data stores for well-known database images),
 * Services and Ingresses determine what is reachable from outside, and
 * environment variables that mention another Service's DNS name become flows.
 */

import yaml from "js-yaml"
import type { Dfd, DfdNode } from "@/lib/analysis/dfd"
import { DfdBuilder, ZONES, tagsFor } from "./common"

type K8sObject = {
  kind?: string
  metadata?: { name?: string; namespace?: string; labels?: Record<string, string> }
  spec?: Record<string, unknown>
}

const WORKLOADS = new Set(["Deployment", "StatefulSet", "DaemonSet", "Job", "CronJob"])
const DB_IMAGE = /postgres|mysql|mariadb|mongo|redis|cassandra|elasticsearch|opensearch|clickhouse|qdrant|weaviate|milvus|minio/i

type Container = { image?: string; env?: Array<{ name?: string; value?: string }> }

function podSpec(o: K8sObject): { labels: Record<string, string>; containers: Container[] } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const spec = o.spec as any
  const template = o.kind === "CronJob" ? spec?.jobTemplate?.spec?.template : spec?.template
  return {
    labels: template?.metadata?.labels ?? {},
    containers: [...(template?.spec?.containers ?? []), ...(template?.spec?.initContainers ?? [])],
  }
}

function matches(selector: Record<string, string> | undefined, labels: Record<string, string>): boolean {
  if (!selector || !Object.keys(selector).length) return false
  return Object.entries(selector).every(([k, v]) => labels[k] === v)
}

export function parseKubernetes(src: string): Dfd {
  const docs: K8sObject[] = []
  yaml.loadAll(src, (d) => {
    if (!d || typeof d !== "object") return
    const o = d as K8sObject & { items?: K8sObject[] }
    if (o.kind === "List" && Array.isArray(o.items)) docs.push(...o.items)
    else docs.push(o)
  })

  const b = new DfdBuilder("k8s")
  const workloads: Array<{ node: DfdNode; labels: Record<string, string>; containers: Container[] }> = []

  for (const o of docs) {
    if (!o.kind || !WORKLOADS.has(o.kind) || !o.metadata?.name) continue
    const { labels, containers } = podSpec(o)
    const images = containers.map((c) => c.image ?? "").filter(Boolean)
    const isDb = images.some((i) => DB_IMAGE.test(i))
    const node = b.node(`${o.metadata.namespace ?? "default"}/${o.metadata.name}`, {
      name: o.metadata.name,
      kind: isDb ? "datastore" : "process",
      zoneId: ZONES.internal.id,
      tech: [o.kind, ...images.slice(0, 3)],
      tags: tagsFor(images.join(" ") + " " + o.metadata.name),
      description: `Kubernetes ${o.kind}${images.length ? ` running ${images.slice(0, 2).join(", ")}` : ""}`,
    })
    workloads.push({ node, labels, containers })
  }

  // Services: map service name → workloads; LoadBalancer / NodePort expose them
  const serviceTargets = new Map<string, DfdNode[]>()
  for (const o of docs) {
    if (o.kind !== "Service" || !o.metadata?.name) continue
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spec = o.spec as any
    const targets = workloads.filter((w) => matches(spec?.selector, w.labels)).map((w) => w.node)
    serviceTargets.set(o.metadata.name, targets)
    if (spec?.type === "LoadBalancer" || spec?.type === "NodePort") {
      for (const t of targets) {
        t.internetFacing = true
        t.zoneId = ZONES.dmz.id
      }
    }
  }

  const user = () => b.node("internet-user", { name: "Internet user", kind: "external", zoneId: ZONES.internet.id, tags: [] })

  for (const o of docs) {
    if (o.kind !== "Ingress" || !o.metadata?.name) continue
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spec = o.spec as any
    const tls = Array.isArray(spec?.tls) && spec.tls.length > 0
    const ingress = b.node(`ingress/${o.metadata.name}`, {
      name: `${o.metadata.name} (Ingress)`,
      kind: "process",
      zoneId: ZONES.dmz.id,
      internetFacing: true,
      tech: ["Ingress"],
      tags: ["api"],
      description: tls ? "Ingress with TLS" : "Ingress without a TLS section",
    })
    b.flow(user(), ingress, { label: "Requests", protocol: tls ? "HTTPS" : "HTTP", encrypted: tls })
    const backends: string[] = []
    for (const rule of spec?.rules ?? []) {
      for (const p of rule?.http?.paths ?? []) {
        const svc = p?.backend?.service?.name ?? p?.backend?.serviceName
        if (svc) backends.push(svc)
      }
    }
    if (spec?.defaultBackend?.service?.name) backends.push(spec.defaultBackend.service.name)
    for (const svc of backends) {
      for (const t of serviceTargets.get(svc) ?? []) b.flow(ingress, t, { label: `routes to ${svc}`, protocol: "HTTP" })
    }
  }

  for (const w of workloads) {
    if (w.node.internetFacing) b.flow(user(), w.node, { label: "Requests", protocol: "HTTP" })
  }

  // Env values that name another Service (svc, svc.ns, svc.ns.svc.cluster.local) → flows
  const names = [...serviceTargets.keys()].sort((a, b2) => b2.length - a.length)
  for (const w of workloads) {
    for (const c of w.containers) {
      for (const e of c.env ?? []) {
        const v = e.value ?? ""
        for (const svc of names) {
          const re = new RegExp(`(^|[/@:\\s])${svc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\.|:|/|$)`)
          if (!re.test(v)) continue
          for (const t of serviceTargets.get(svc) ?? []) {
            const encrypted = /^(https|rediss|amqps|mongodb\+srv):/i.test(v) ? true : /^(http|redis|amqp|postgres(ql)?|mysql):/i.test(v) ? false : undefined
            b.flow(w.node, t, { label: e.name ?? `calls ${svc}`, encrypted })
          }
        }
      }
    }
  }
  return b.build()
}
