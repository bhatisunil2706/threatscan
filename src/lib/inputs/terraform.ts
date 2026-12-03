/**
 * Terraform → partial DFD.
 *
 * A light HCL reader: finds `resource "type" "name" { … }` blocks, maps known
 * resource types to DFD elements, and turns references between resources
 * (e.g. a Lambda's environment pointing at a DynamoDB table) into flows.
 * It doesn't evaluate HCL; it reads what is written.
 */

import type { Dfd, DfdNode, NodeKind, NodeTag } from "@/lib/analysis/dfd"
import { DfdBuilder, ZONES } from "./common"

type Block = { type: string; name: string; body: string }

type Mapping = { kind: NodeKind; tags?: NodeTag[]; edge?: boolean; label: string }

const MAP: Array<[RegExp, Mapping]> = [
  // Entry points
  [/^(aws_lb|aws_alb|aws_elb)$/, { kind: "process", tags: ["api"], edge: true, label: "Load balancer" }],
  [/^aws_api_gateway_rest_api$|^aws_apigatewayv2_api$/, { kind: "process", tags: ["api"], edge: true, label: "API Gateway" }],
  [/^aws_cloudfront_distribution$/, { kind: "process", tags: ["web"], edge: true, label: "CDN" }],
  [/^azurerm_(application_gateway|api_management|frontdoor.*)$/, { kind: "process", tags: ["api"], edge: true, label: "Gateway" }],
  [/^google_compute_(global_)?forwarding_rule$|^google_api_gateway_gateway$/, { kind: "process", tags: ["api"], edge: true, label: "Load balancer" }],
  // Compute
  [/^aws_lambda_function$/, { kind: "process", label: "Lambda function" }],
  [/^aws_(ecs_service|instance|eks_cluster|apprunner_service|elastic_beanstalk_environment)$/, { kind: "process", label: "Service" }],
  [/^google_(cloud_run_(v2_)?service|cloudfunctions2?_function|container_cluster|compute_instance)$/, { kind: "process", label: "Service" }],
  [/^azurerm_((linux|windows)_(web|function)_app|container_app|kubernetes_cluster|(linux|windows)_virtual_machine)$/, { kind: "process", label: "Service" }],
  [/^aws_cognito_user_pool$/, { kind: "process", tags: ["auth"], label: "Cognito user pool" }],
  // AI
  [/^aws_sagemaker_endpoint$/, { kind: "process", tags: ["model"], label: "SageMaker endpoint" }],
  [/^aws_bedrock/, { kind: "external", tags: ["llm", "third-party"], label: "Amazon Bedrock" }],
  [/^google_vertex_ai_(endpoint|index_endpoint)$/, { kind: "process", tags: ["model"], label: "Vertex AI endpoint" }],
  [/^google_vertex_ai_index$/, { kind: "datastore", tags: ["vector-store"], label: "Vector index" }],
  [/^azurerm_cognitive_(account|deployment)$/, { kind: "external", tags: ["llm", "third-party"], label: "Azure AI service" }],
  // Data
  [/^aws_(db_instance|rds_cluster|dynamodb_table|docdb_cluster|redshift_cluster|neptune_cluster)$/, { kind: "datastore", label: "Database" }],
  [/^google_(sql_database_instance|bigquery_dataset|firestore_database|spanner_instance|bigtable_instance)$/, { kind: "datastore", label: "Database" }],
  [/^azurerm_(postgresql|mysql|mssql|cosmosdb|mariadb)_/, { kind: "datastore", label: "Database" }],
  [/^aws_s3_bucket$|^google_storage_bucket$|^azurerm_storage_account$/, { kind: "datastore", label: "Object storage" }],
  [/^aws_elasticache_(cluster|replication_group)$|^azurerm_redis_cache$|^google_redis_instance$/, { kind: "datastore", label: "Cache" }],
  [/^aws_opensearch_domain$|^aws_elasticsearch_domain$/, { kind: "datastore", label: "Search index" }],
  [/^aws_(sqs_queue|sns_topic|kinesis_stream|msk_cluster|mq_broker)$|^google_pubsub_topic$|^azurerm_(servicebus_namespace|eventhub_namespace)$/, { kind: "datastore", tags: ["queue"], label: "Queue / topic" }],
  [/^aws_secretsmanager_secret$|^aws_kms_key$|^azurerm_key_vault$|^google_(secret_manager_secret|kms_key_ring)$/, { kind: "datastore", tags: ["secrets"], label: "Secrets / keys" }],
  [/^aws_cloudwatch_log_group$|^aws_cloudtrail$|^google_logging_project_sink$|^azurerm_log_analytics_workspace$/, { kind: "datastore", tags: ["logging"], label: "Logs" }],
]

/** Extract resource blocks with brace matching that skips quoted strings and comments. */
export function resourceBlocks(src: string): Block[] {
  const out: Block[] = []
  const re = /resource\s+"([A-Za-z0-9_]+)"\s+"([A-Za-z0-9_-]+)"\s*\{/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    let depth = 1
    let i = re.lastIndex
    let inStr = false
    while (i < src.length && depth > 0) {
      const ch = src[i]
      if (inStr) {
        if (ch === "\\") i++
        else if (ch === '"') inStr = false
      } else if (ch === '"') inStr = true
      else if (ch === "#" || (ch === "/" && src[i + 1] === "/")) {
        const nl = src.indexOf("\n", i)
        i = nl === -1 ? src.length : nl
        continue
      } else if (ch === "{") depth++
      else if (ch === "}") depth--
      i++
    }
    out.push({ type: m[1], name: m[2], body: src.slice(re.lastIndex, i - 1) })
    re.lastIndex = i
  }
  return out
}

function attr(body: string, name: string): string | undefined {
  const m = body.match(new RegExp(`^\\s*${name}\\s*=\\s*("?)([^"\\n]*)\\1`, "m"))
  return m?.[2]?.trim()
}

export function parseTerraform(src: string): Dfd {
  const b = new DfdBuilder("tf")
  const blocks = resourceBlocks(src)
  const keyOf = (bl: Block) => `${bl.type}.${bl.name}`
  const mapped = new Map<string, DfdNode>()

  // Public-access settings that live in separate resources
  const publicBuckets = new Set<string>()
  for (const bl of blocks) {
    if (bl.type === "aws_s3_bucket_public_access_block" && /block_public_(acls|policy)\s*=\s*false/.test(bl.body)) {
      const ref = bl.body.match(/bucket\s*=\s*aws_s3_bucket\.([A-Za-z0-9_-]+)/)
      if (ref) publicBuckets.add(`aws_s3_bucket.${ref[1]}`)
    }
    if (bl.type === "aws_s3_bucket_acl" && /acl\s*=\s*"public-read/.test(bl.body)) {
      const ref = bl.body.match(/bucket\s*=\s*aws_s3_bucket\.([A-Za-z0-9_-]+)/)
      if (ref) publicBuckets.add(`aws_s3_bucket.${ref[1]}`)
    }
  }

  for (const bl of blocks) {
    const hit = MAP.find(([re]) => re.test(bl.type))
    if (!hit) continue
    const map = hit[1]
    const key = keyOf(bl)
    let internetFacing = !!map.edge
    if (/^(aws_lb|aws_alb|aws_elb)$/.test(bl.type) && attr(bl.body, "internal") === "true") internetFacing = false
    if (attr(bl.body, "publicly_accessible") === "true") internetFacing = true
    if (publicBuckets.has(key) || /acl\s*=\s*"public-read/.test(bl.body)) internetFacing = true
    const notes: string[] = []
    if (attr(bl.body, "storage_encrypted") === "false") notes.push("storage_encrypted = false")
    if (internetFacing && map.kind === "datastore") notes.push("publicly accessible")
    const zone = map.kind === "external" ? ZONES.thirdParty : internetFacing ? ZONES.dmz : ZONES.internal
    const node = b.node(key, {
      name: `${bl.name} (${map.label})`,
      kind: map.kind,
      zoneId: zone.id,
      internetFacing,
      tech: [bl.type],
      tags: map.tags ?? [],
      description: notes.length ? `Terraform ${bl.type}: ${notes.join(", ")}` : `Terraform ${bl.type}`,
    })
    mapped.set(key, node)
  }

  // References between mapped resources become flows (from the referrer to what it uses)
  for (const bl of blocks) {
    const from = mapped.get(keyOf(bl))
    if (!from || from.kind === "datastore") continue
    const refs = bl.body.matchAll(/\b([a-z][a-z0-9_]+)\.([A-Za-z0-9_-]+)\.(?:[a-z_]+)/g)
    for (const r of refs) {
      const to = mapped.get(`${r[1]}.${r[2]}`)
      if (!to || to.id === from.id) continue
      b.flow(from, to, { label: `uses ${to.name}`, protocol: undefined })
    }
  }

  // Internet users reach every internet-facing entry point
  const edges = [...mapped.values()].filter((n) => n.internetFacing && n.kind === "process")
  if (edges.length) {
    const user = b.node("internet-user", { name: "Internet user", kind: "external", zoneId: ZONES.internet.id, tags: [] })
    for (const e of edges) b.flow(user, e, { label: "Requests", protocol: "HTTPS", encrypted: true })
  }
  return b.build()
}
