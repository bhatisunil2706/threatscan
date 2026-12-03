/**
 * STRIDE-per-element patterns.
 *
 * Element applicability follows the classic STRIDE-per-element chart:
 *   external entity: S, R   process: S T R I D E
 *   data store: T, I, D (R for logs)   data flow: T, I, D
 */

import { crossesBoundary, zoneOf, type Dfd, type DfdNode } from "@/lib/analysis/dfd"
import { OWASP, type ElementRef, type ThreatPattern } from "./types"

const node = (el: ElementRef) => (el.type === "node" ? el.node : null)
const flow = (el: ElementRef) => (el.type === "flow" ? el.flow : null)

/** Flows arriving at a node from a less-trusted zone (or from the internet). */
function inboundFromLessTrusted(dfd: Dfd, n: DfdNode): boolean {
  const rank = { untrusted: 0, semi: 1, trusted: 2 }
  const mine = zoneOf(dfd, n.id)
  return dfd.flows.some((f) => {
    if (f.to !== n.id) return false
    const theirs = zoneOf(dfd, f.from)
    return !!mine && !!theirs && rank[theirs.trust] < rank[mine.trust]
  }) || !!n.internetFacing
}

function hasOutboundToExternal(dfd: Dfd, n: DfdNode): boolean {
  return dfd.flows.some(
    (f) => f.from === n.id && dfd.nodes.find((x) => x.id === f.to)?.kind === "external"
  )
}

function sendsIntoSystem(dfd: Dfd, n: DfdNode): boolean {
  return dfd.flows.some((f) => f.from === n.id)
}

const SENSITIVE_DATA = /pii|personal|credential|password|token|secret|financial|payment|card|health|phi/i

export const STRIDE_PATTERNS: ThreatPattern[] = [
  // ── Spoofing ──────────────────────────────────────────────────────────────
  {
    id: "stride.s.external-identity",
    framework: "STRIDE",
    category: "Spoofing",
    stride: "SPOOFING",
    kinds: ["external"],
    when: (el, dfd) => !!node(el) && sendsIntoSystem(dfd, node(el)!),
    title: "Impersonation of {name}",
    description:
      "An attacker poses as {name} (stolen credentials, forged tokens or a look-alike client) and the system accepts the requests as genuine.",
    mitigation:
      "Authenticate {name} on every request (MFA for people; mTLS, signed requests or short-lived OAuth client credentials for systems) and bind sessions to the authenticated identity.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-287", "CWE-290"],
    capec: ["CAPEC-151"],
    refs: [OWASP.A07],
  },
  {
    id: "stride.s.process-missing-auth",
    framework: "STRIDE",
    category: "Spoofing",
    stride: "SPOOFING",
    kinds: ["process"],
    when: (el, dfd) => !!node(el) && inboundFromLessTrusted(dfd, node(el)!),
    title: "Unauthenticated access to {name}",
    description:
      "{name} accepts requests from a less-trusted zone. Any endpoint that does not enforce authentication lets callers act without proving who they are.",
    mitigation:
      "Deny by default: require authentication on every route of {name} via shared middleware, list any intentionally public endpoints explicitly, and test for unauthenticated access in CI.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-306", "CWE-287"],
    capec: ["CAPEC-115"],
    refs: [OWASP.A07, OWASP.API2],
  },
  {
    id: "stride.s.session-replay",
    framework: "STRIDE",
    category: "Spoofing",
    stride: "SPOOFING",
    kinds: ["process"],
    anyTags: ["web", "api", "auth", "mobile"],
    title: "Session or token replay against {name}",
    description:
      "Tokens or session cookies used with {name} can be stolen (XSS, logs, insecure storage) and replayed to hijack a user's session.",
    mitigation:
      "Use short-lived access tokens with rotation, Secure/HttpOnly/SameSite cookies, token binding or sender-constrained tokens where possible, and server-side revocation on logout and password change.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-294", "CWE-384"],
    capec: ["CAPEC-60", "CAPEC-593"],
    refs: [OWASP.A07],
  },

  // ── Tampering ─────────────────────────────────────────────────────────────
  {
    id: "stride.t.process-injection",
    framework: "STRIDE",
    category: "Tampering",
    stride: "TAMPERING",
    kinds: ["process"],
    when: (el, dfd) => !!node(el) && inboundFromLessTrusted(dfd, node(el)!),
    title: "Injection through untrusted input to {name}",
    description:
      "Input reaching {name} from a less-trusted zone can carry SQL, NoSQL, command, template or deserialization payloads that change what {name} executes.",
    mitigation:
      "Validate input against strict schemas at the boundary of {name}, use parameterised queries / ORM methods, avoid shell and dynamic evaluation, and disable unsafe deserialization.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-20", "CWE-74", "CWE-89"],
    capec: ["CAPEC-66", "CAPEC-152"],
    refs: [OWASP.A03],
  },
  {
    id: "stride.t.flow-integrity",
    framework: "STRIDE",
    category: "Tampering",
    stride: "TAMPERING",
    kinds: ["flow"],
    when: (el, dfd) => !!flow(el) && (flow(el)!.encrypted === false || crossesBoundary(dfd, flow(el)!)),
    title: "Tampering with data in transit on {name}",
    description:
      "Data on the flow {name} can be altered by an adversary in the middle if the channel is unencrypted or the peer is not verified.",
    mitigation:
      "Use TLS 1.2+ with certificate verification (mTLS between services), and sign or MAC messages whose integrity matters beyond the transport.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-319", "CWE-345"],
    capec: ["CAPEC-94"],
    refs: [OWASP.A02],
  },
  {
    id: "stride.t.datastore-modification",
    framework: "STRIDE",
    category: "Tampering",
    stride: "TAMPERING",
    kinds: ["datastore"],
    title: "Unauthorized modification of data in {name}",
    description:
      "Over-broad credentials or network access to {name} let a compromised service or insider change stored records without detection.",
    mitigation:
      "Give each service a least-privilege database role, restrict network access to {name}, and enable change auditing or immutable history for critical tables.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-284", "CWE-732"],
    capec: [],
    refs: [OWASP.A01],
  },

  // ── Repudiation ───────────────────────────────────────────────────────────
  {
    id: "stride.r.process-audit",
    framework: "STRIDE",
    category: "Repudiation",
    stride: "REPUDIATION",
    kinds: ["process"],
    when: (el) =>
      !!node(el) &&
      (node(el)!.tags ?? []).some((t) => ["admin", "payment", "auth", "pii", "api"].includes(t)),
    title: "Actions in {name} cannot be attributed",
    description:
      "Security-relevant actions performed through {name} (logins, permission changes, data exports, payments) are not recorded in a tamper-evident audit trail, so users can deny them and incidents cannot be reconstructed.",
    mitigation:
      "Write structured audit events (actor, action, target, time, source IP) for security-relevant actions in {name} to an append-only store, and neutralise user input written to logs.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: ["CWE-778", "CWE-117"],
    capec: ["CAPEC-93", "CAPEC-268"],
    refs: [OWASP.A09],
  },
  {
    id: "stride.r.log-store",
    framework: "STRIDE",
    category: "Repudiation",
    stride: "REPUDIATION",
    kinds: ["datastore"],
    anyTags: ["logging"],
    title: "Audit logs in {name} can be altered or deleted",
    description: "Whoever can write to {name} can also erase or rewrite evidence of their actions.",
    mitigation:
      "Ship logs to a separate account or service with write-once retention, restrict delete rights, and alert on gaps in log delivery.",
    likelihood: "Low",
    impact: "Medium",
    cwe: ["CWE-778"],
    capec: ["CAPEC-268"],
    refs: [OWASP.A09],
  },

  // ── Information disclosure ────────────────────────────────────────────────
  {
    id: "stride.i.flow-eavesdropping",
    framework: "STRIDE",
    category: "Information disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["flow"],
    when: (el, dfd) => {
      const f = flow(el)
      if (!f) return false
      const sensitive = (f.data ?? []).some((d) => SENSITIVE_DATA.test(d)) || SENSITIVE_DATA.test(f.label)
      return f.encrypted === false || (sensitive && crossesBoundary(dfd, f))
    },
    title: "Eavesdropping on {name}",
    description:
      "Sensitive data carried on {name} can be captured by anyone on the network path if the channel is unencrypted or terminates TLS at an untrusted hop.",
    mitigation:
      "Encrypt the flow end-to-end with TLS 1.2+ (mTLS internally), disable plaintext fallbacks, and avoid putting sensitive data in URLs where proxies log it.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-319"],
    capec: ["CAPEC-157"],
    refs: [OWASP.A02],
  },
  {
    id: "stride.i.datastore-exposure",
    framework: "STRIDE",
    category: "Information disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["datastore"],
    title: "Sensitive data exposure from {name}",
    description:
      "Data in {name} is exposed if storage is unencrypted, backups or snapshots are shared, or access is broader than the services that need it.",
    mitigation:
      "Encrypt {name} at rest with managed keys, encrypt backups, restrict access to named service identities, and minimise the sensitive fields stored.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-311", "CWE-200"],
    capec: [],
    refs: [OWASP.A02],
  },
  {
    id: "stride.i.process-error-leak",
    framework: "STRIDE",
    category: "Information disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process"],
    when: (el, dfd) => !!node(el) && inboundFromLessTrusted(dfd, node(el)!),
    title: "Internal details leaked by {name}",
    description:
      "Verbose errors, stack traces, debug endpoints or over-broad API responses from {name} reveal internals and data that help an attacker.",
    mitigation:
      "Return generic error messages, disable debug modes in production, and shape API responses with explicit allow-listed fields.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: ["CWE-209", "CWE-200"],
    capec: ["CAPEC-54"],
    refs: [OWASP.A05],
  },
  {
    id: "stride.i.secrets-handling",
    framework: "STRIDE",
    category: "Information disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process"],
    when: (el, dfd) => !!node(el) && hasOutboundToExternal(dfd, node(el)!),
    title: "Credentials for third-party calls exposed in {name}",
    description:
      "API keys and tokens {name} uses to call third parties can leak through source code, images, logs or environment dumps.",
    mitigation:
      "Load credentials from a secrets manager at runtime, scope and rotate them, never log them, and scan repositories and images for committed secrets.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-798", "CWE-522"],
    capec: [],
    refs: [OWASP.A07],
  },

  // ── Denial of service ─────────────────────────────────────────────────────
  {
    id: "stride.d.process-exhaustion",
    framework: "STRIDE",
    category: "Denial of service",
    stride: "DENIAL_OF_SERVICE",
    kinds: ["process"],
    when: (el, dfd) => !!node(el) && inboundFromLessTrusted(dfd, node(el)!),
    title: "Resource exhaustion of {name}",
    description:
      "Without rate limits, quotas and request size limits, {name} can be overwhelmed by floods or by expensive requests, taking dependent features down.",
    mitigation:
      "Apply per-client rate limits and quotas, cap request and payload sizes, set timeouts on downstream calls, and autoscale behind a WAF or CDN.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: ["CWE-770", "CWE-400"],
    capec: ["CAPEC-125"],
    refs: [OWASP.API4],
  },
  {
    id: "stride.d.datastore-availability",
    framework: "STRIDE",
    category: "Denial of service",
    stride: "DENIAL_OF_SERVICE",
    kinds: ["datastore"],
    title: "Loss or exhaustion of {name}",
    description:
      "{name} can be filled, locked or corrupted (runaway writes, ransomware, accidental deletion), making the data unavailable.",
    mitigation:
      "Set storage quotas and connection limits, keep tested point-in-time backups in a separate account, and enable deletion protection.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-400"],
    capec: [],
    refs: [],
  },

  // ── Elevation of privilege ────────────────────────────────────────────────
  {
    id: "stride.e.process-authz",
    framework: "STRIDE",
    category: "Elevation of privilege",
    stride: "ELEVATION_OF_PRIVILEGE",
    kinds: ["process"],
    when: (el, dfd) =>
      !!node(el) &&
      ((node(el)!.tags ?? []).some((t) => ["api", "admin", "web", "mobile"].includes(t)) ||
        inboundFromLessTrusted(dfd, node(el)!)),
    title: "Broken access control in {name}",
    description:
      "{name} may let a user act on objects or functions that belong to another user or role, e.g. by changing an ID in the request or calling an admin endpoint directly.",
    mitigation:
      "Check authorization server-side on every request for both the function and the specific object, derive ownership from the session not the request, and add tests for cross-tenant and cross-role access.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-285", "CWE-639", "CWE-269"],
    capec: ["CAPEC-122", "CAPEC-233"],
    refs: [OWASP.A01, OWASP.API1, OWASP.API5],
  },
  {
    id: "stride.e.process-ssrf",
    framework: "STRIDE",
    category: "Elevation of privilege",
    stride: "ELEVATION_OF_PRIVILEGE",
    kinds: ["process"],
    when: (el, dfd) =>
      !!node(el) && inboundFromLessTrusted(dfd, node(el)!) && hasOutboundToExternal(dfd, node(el)!),
    title: "Server-side request forgery through {name}",
    description:
      "{name} takes untrusted input and makes outbound requests; if the destination can be influenced, attackers can reach internal services or cloud metadata endpoints from its network position.",
    mitigation:
      "Allow-list outbound destinations, resolve and block private/link-local addresses after DNS resolution, and run {name} with network egress restricted to what it needs.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-918"],
    capec: ["CAPEC-664"],
    refs: [OWASP.A10, OWASP.API7],
  },
  {
    id: "stride.t.third-party-response",
    framework: "STRIDE",
    category: "Tampering",
    stride: "TAMPERING",
    kinds: ["external"],
    anyTags: ["third-party"],
    when: (el, dfd) => !!node(el) && dfd.flows.some((f) => f.from === node(el)!.id || f.to === node(el)!.id),
    title: "Compromised or spoofed responses from {name}",
    description:
      "If {name} is compromised or its responses and webhooks are not verified, the system acts on forged data (e.g. fake payment confirmations or identity assertions).",
    mitigation:
      "Verify webhook signatures and TLS certificates, validate response schemas, treat {name} output as untrusted input, and keep a fallback if it fails.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-345", "CWE-829"],
    capec: [],
    refs: [OWASP.A08],
  },
]
