import type { Dfd, DfdFlow, DfdNode, NodeKind, NodeTag } from "@/lib/analysis/dfd"

export type Framework = "STRIDE" | "LINDDUN" | "AI"

export type StrideCategory =
  | "SPOOFING"
  | "TAMPERING"
  | "REPUDIATION"
  | "INFORMATION_DISCLOSURE"
  | "DENIAL_OF_SERVICE"
  | "ELEVATION_OF_PRIVILEGE"

export type Level = "High" | "Medium" | "Low"

export type Reference = {
  source: "OWASP Top 10 2021" | "OWASP API Top 10 2023" | "OWASP LLM Top 10 2025" | "MITRE ATLAS" | "LINDDUN"
  id: string
  title: string
}

export type ElementRef =
  | { type: "node"; node: DfdNode }
  | { type: "flow"; flow: DfdFlow }

export type ThreatPattern = {
  /** Stable id, part of every threat fingerprint. Never rename once shipped. */
  id: string
  framework: Framework
  /** Category label shown in the UI, e.g. "Spoofing", "Linking", "LLM01 Prompt Injection". */
  category: string
  /** Nearest STRIDE class, so every threat also fits the STRIDE views. */
  stride: StrideCategory
  /** Which element kinds the pattern is checked against ("flow" for data flows). */
  kinds: Array<NodeKind | "flow">
  /** If set, a node must carry at least one of these tags. */
  anyTags?: NodeTag[]
  /** Extra applicability test. */
  when?: (el: ElementRef, dfd: Dfd) => boolean
  /** Title template: {name} is the element name. */
  title: string
  description: string
  mitigation: string
  likelihood: Level
  impact: Level
  cwe: string[]
  capec: string[]
  refs: Reference[]
}

export const OWASP = {
  A01: { source: "OWASP Top 10 2021", id: "A01", title: "Broken Access Control" },
  A02: { source: "OWASP Top 10 2021", id: "A02", title: "Cryptographic Failures" },
  A03: { source: "OWASP Top 10 2021", id: "A03", title: "Injection" },
  A04: { source: "OWASP Top 10 2021", id: "A04", title: "Insecure Design" },
  A05: { source: "OWASP Top 10 2021", id: "A05", title: "Security Misconfiguration" },
  A07: { source: "OWASP Top 10 2021", id: "A07", title: "Identification and Authentication Failures" },
  A08: { source: "OWASP Top 10 2021", id: "A08", title: "Software and Data Integrity Failures" },
  A09: { source: "OWASP Top 10 2021", id: "A09", title: "Security Logging and Monitoring Failures" },
  A10: { source: "OWASP Top 10 2021", id: "A10", title: "Server-Side Request Forgery" },
  API1: { source: "OWASP API Top 10 2023", id: "API1", title: "Broken Object Level Authorization" },
  API2: { source: "OWASP API Top 10 2023", id: "API2", title: "Broken Authentication" },
  API4: { source: "OWASP API Top 10 2023", id: "API4", title: "Unrestricted Resource Consumption" },
  API5: { source: "OWASP API Top 10 2023", id: "API5", title: "Broken Function Level Authorization" },
  API7: { source: "OWASP API Top 10 2023", id: "API7", title: "Server Side Request Forgery" },
} satisfies Record<string, Reference>
