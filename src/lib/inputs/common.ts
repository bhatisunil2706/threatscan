import type { Dfd, DfdFlow, DfdNode, DfdZone, NodeTag } from "@/lib/analysis/dfd"

/** Zones use the same ids and names as the draft builder so imports merge cleanly. */
export const ZONES: Record<"internet" | "dmz" | "internal" | "thirdParty", DfdZone> = {
  internet: { id: "zone-internet", name: "Internet", trust: "untrusted" },
  dmz: { id: "zone-dmz", name: "Edge / DMZ", trust: "semi" },
  internal: { id: "zone-internal", name: "Internal network", trust: "trusted" },
  thirdParty: { id: "zone-third-party", name: "Third parties", trust: "untrusted" },
}

export class DfdBuilder {
  private nodes = new Map<string, DfdNode>()
  private flows: DfdFlow[] = []
  private ids = new Set<string>()

  constructor(private prefix: string) {}

  private id(base: string): string {
    const clean = `${this.prefix}-${base}`.toLowerCase().replace(/[^a-z0-9_.:-]+/g, "-").slice(0, 60)
    let candidate = clean
    let i = 2
    while (this.ids.has(candidate)) candidate = `${clean}-${i++}`
    this.ids.add(candidate)
    return candidate
  }

  node(key: string, n: Omit<DfdNode, "id">): DfdNode {
    const existing = this.nodes.get(key)
    if (existing) {
      existing.tags = [...new Set([...(existing.tags ?? []), ...(n.tags ?? [])])]
      if (n.internetFacing) existing.internetFacing = true
      return existing
    }
    const created: DfdNode = { ...n, id: this.id(key), name: n.name.slice(0, 200) }
    this.nodes.set(key, created)
    return created
  }

  get(key: string): DfdNode | undefined {
    return this.nodes.get(key)
  }

  flow(from: DfdNode, to: DfdNode, f: Omit<DfdFlow, "id" | "from" | "to">) {
    if (from.id === to.id) return
    if (this.flows.some((x) => x.from === from.id && x.to === to.id)) return
    this.flows.push({ ...f, id: this.id(`f-${from.id}-${to.id}`), from: from.id, to: to.id, label: f.label.slice(0, 200) })
  }

  build(): Dfd {
    const nodes = [...this.nodes.values()]
    const used = new Set(nodes.map((n) => n.zoneId))
    return {
      version: 1,
      source: "import",
      zones: Object.values(ZONES).filter((z) => used.has(z.id)),
      nodes,
      flows: this.flows,
    }
  }
}

const TAG_HINTS: Array<[RegExp, NodeTag]> = [
  [/redis|memcache|elasticache/i, "secrets"],
  [/kafka|rabbit|nats|sqs|sns|pubsub|servicebus|kinesis|eventhub/i, "queue"],
  [/ollama|vllm|llama|text-generation|tgi|openai|anthropic|bedrock|vertex|cognitive|sagemaker/i, "llm"],
  [/qdrant|weaviate|milvus|chroma|pinecone|pgvector|opensearch.*vector/i, "vector-store"],
  [/vault|kms|key_vault|secretsmanager|secret_manager/i, "secrets"],
  [/keycloak|cognito|auth0|okta|dex|oauth/i, "auth"],
  [/log|cloudtrail|loki|elastic|splunk|fluent/i, "logging"],
]

/**
 * Best-effort tags from a technology name. Personal data ("pii") is never
 * inferred from technology alone — people tag it in the diagram editor.
 */
export function tagsFor(text: string): NodeTag[] {
  const tags = new Set<NodeTag>()
  for (const [re, tag] of TAG_HINTS) if (re.test(text)) tags.add(tag)
  return [...tags]
}
