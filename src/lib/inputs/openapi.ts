/**
 * OpenAPI (2.0 / 3.x) → partial DFD.
 *
 * One process for the API, one external client entity, a flow carrying the
 * data classes found in request/response schemas, and notes on operations
 * that declare no security.
 */

import yaml from "js-yaml"
import type { Dfd, NodeTag } from "@/lib/analysis/dfd"
import { DfdBuilder, ZONES } from "./common"

const METHODS = ["get", "put", "post", "delete", "patch", "options", "head"]

const PII_FIELDS = /^(e?mail|email_?address|phone|phone_?number|mobile|first_?name|last_?name|full_?name|date_?of_?birth|dob|birth_?date|ssn|national_?id|passport|address|street|postcode|zip|ip_?address|location|lat|lng|latitude|longitude)$/i
const CRED_FIELDS = /^(password|passwd|secret|token|access_?token|refresh_?token|api_?key|client_?secret|otp)$/i
const PAY_FIELDS = /^(card_?number|pan|cvv|cvc|iban|account_?number|routing_?number)$/i

type Json = Record<string, unknown>

function walkProperties(schema: unknown, visit: (name: string) => void, seen = new Set<unknown>(), depth = 0) {
  if (!schema || typeof schema !== "object" || seen.has(schema) || depth > 12) return
  seen.add(schema)
  const s = schema as Json
  if (s.properties && typeof s.properties === "object") {
    for (const [name, child] of Object.entries(s.properties as Json)) {
      visit(name)
      walkProperties(child, visit, seen, depth + 1)
    }
  }
  for (const k of ["items", "additionalProperties"]) walkProperties(s[k], visit, seen, depth + 1)
  for (const k of ["allOf", "anyOf", "oneOf"]) {
    if (Array.isArray(s[k])) for (const c of s[k] as unknown[]) walkProperties(c, visit, seen, depth + 1)
  }
}

export function parseOpenApi(src: string): Dfd {
  let doc: Json
  try {
    doc = (src.trim().startsWith("{") ? JSON.parse(src) : yaml.load(src)) as Json
  } catch (e) {
    throw new Error(`Could not parse the OpenAPI document: ${(e as Error).message.slice(0, 120)}`)
  }
  if (!doc || typeof doc !== "object" || (!doc.openapi && !doc.swagger)) {
    throw new Error("Not an OpenAPI or Swagger document (missing the openapi / swagger field)")
  }

  const info = (doc.info as Json) ?? {}
  const title = String(info.title ?? "API").slice(0, 120)
  const paths = (doc.paths as Json) ?? {}
  const globalSecurity = Array.isArray(doc.security) ? (doc.security as unknown[]) : undefined
  const schemes = Object.entries(
    (((doc.components as Json)?.securitySchemes ?? doc.securityDefinitions) as Json) ?? {}
  ).map(([name, v]) => {
    const s = v as Json
    return `${name}: ${s.type}${s.scheme ? `/${s.scheme}` : ""}${s.in ? ` in ${s.in}` : ""}`
  })

  let operations = 0
  const unauthenticated: string[] = []
  let adminPaths = false
  for (const [path, item] of Object.entries(paths)) {
    if (/admin|internal|manage/i.test(path)) adminPaths = true
    for (const m of METHODS) {
      const op = (item as Json)?.[m] as Json | undefined
      if (!op) continue
      operations++
      const sec = Array.isArray(op.security) ? (op.security as unknown[]) : globalSecurity
      const open = !sec || sec.length === 0 || sec.every((r) => r && typeof r === "object" && Object.keys(r).length === 0)
      if (open) unauthenticated.push(`${m.toUpperCase()} ${path}`)
    }
  }

  const fields = new Set<string>()
  walkProperties({ properties: ((doc.components as Json)?.schemas ?? doc.definitions) ?? {} }, (n) => fields.add(n))
  const data = new Set<string>()
  for (const f of fields) {
    if (PII_FIELDS.test(f)) data.add("PII")
    if (CRED_FIELDS.test(f)) data.add("Credentials")
    if (PAY_FIELDS.test(f)) data.add("Payment")
  }

  const tags: NodeTag[] = ["api"]
  if (data.has("PII")) tags.push("pii")
  if (data.has("Payment")) tags.push("payment")
  if (adminPaths) tags.push("admin")

  const b = new DfdBuilder("oas")
  const api = b.node("api", {
    name: title,
    kind: "process",
    zoneId: ZONES.dmz.id,
    internetFacing: true,
    auth: schemes.length ? schemes.join("; ").slice(0, 200) : "none declared",
    tech: ["OpenAPI " + String(doc.openapi ?? doc.swagger)],
    tags,
    description: [
      `${operations} operations.`,
      unauthenticated.length
        ? `${unauthenticated.length} declare no security: ${unauthenticated.slice(0, 6).join(", ")}${unauthenticated.length > 6 ? ", …" : ""}.`
        : "All operations declare security.",
    ].join(" "),
  })
  const client = b.node("client", { name: "API client", kind: "external", zoneId: ZONES.internet.id, tags: [] })
  const servers = Array.isArray(doc.servers) ? (doc.servers as Json[]).map((s) => String(s.url ?? "")) : []
  const plainHttp = servers.some((u) => u.startsWith("http://")) || (Array.isArray(doc.schemes) && (doc.schemes as string[]).includes("http"))
  b.flow(client, api, {
    label: "API requests",
    protocol: plainHttp ? "HTTP" : "HTTPS",
    data: [...data],
    encrypted: plainHttp ? false : true,
    authenticated: unauthenticated.length === operations && operations > 0 ? false : undefined,
  })
  return b.build()
}
