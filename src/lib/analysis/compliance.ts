/**
 * Map threats to compliance controls.
 *
 * Coarse on purpose: each threat is tagged with the controls an auditor would
 * look at for that kind of weakness, so teams can filter "what matters for
 * PCI" or "what supports our GDPR Art. 32 evidence". It is a navigation aid,
 * not a compliance assessment.
 *
 * Tags are "<framework>:<control>"; see COMPLIANCE_FRAMEWORKS for labels.
 */

import type { StrideCategory } from "@/lib/analysis/library/types"

export const COMPLIANCE_FRAMEWORKS = {
  "PCI-DSS": "PCI DSS v4.0",
  GDPR: "GDPR",
  ISO27001: "ISO/IEC 27001:2022 Annex A",
  "NIST-CSF": "NIST CSF 2.0",
  SOC2: "SOC 2 (TSC 2017)",
} as const

export type ComplianceFramework = keyof typeof COMPLIANCE_FRAMEWORKS

export const CONTROL_TITLES: Record<string, string> = {
  "PCI-DSS:Req 3": "Protect stored account data",
  "PCI-DSS:Req 4": "Protect cardholder data with strong cryptography during transmission",
  "PCI-DSS:Req 6": "Develop and maintain secure systems and software",
  "PCI-DSS:Req 7": "Restrict access by business need to know",
  "PCI-DSS:Req 8": "Identify users and authenticate access",
  "PCI-DSS:Req 10": "Log and monitor all access",
  "GDPR:Art. 5(1)(c)": "Data minimisation",
  "GDPR:Art. 5(1)(e)": "Storage limitation",
  "GDPR:Art. 5(2)": "Accountability",
  "GDPR:Art. 12-22": "Data subject rights",
  "GDPR:Art. 25": "Data protection by design and by default",
  "GDPR:Art. 28": "Processors",
  "GDPR:Art. 32": "Security of processing",
  "GDPR:Art. 44-49": "Transfers to third countries",
  "ISO27001:A.5.15": "Access control",
  "ISO27001:A.5.34": "Privacy and protection of PII",
  "ISO27001:A.8.2": "Privileged access rights",
  "ISO27001:A.8.5": "Secure authentication",
  "ISO27001:A.8.14": "Redundancy of information processing facilities",
  "ISO27001:A.8.15": "Logging",
  "ISO27001:A.8.24": "Use of cryptography",
  "ISO27001:A.8.28": "Secure coding",
  "NIST-CSF:PR.AA": "Identity management, authentication and access control",
  "NIST-CSF:PR.DS": "Data security",
  "NIST-CSF:PR.IR": "Technology infrastructure resilience",
  "NIST-CSF:DE.CM": "Continuous monitoring",
  "SOC2:CC6.1": "Logical access security",
  "SOC2:CC6.7": "Restricted transmission and movement of information",
  "SOC2:CC7.2": "Monitoring of system components for anomalies",
  "SOC2:A1.2": "Availability: backup and recovery infrastructure",
}

const BY_STRIDE: Record<StrideCategory, string[]> = {
  SPOOFING: ["PCI-DSS:Req 8", "GDPR:Art. 32", "ISO27001:A.8.5", "NIST-CSF:PR.AA", "SOC2:CC6.1"],
  TAMPERING: ["PCI-DSS:Req 6", "GDPR:Art. 32", "ISO27001:A.8.28", "NIST-CSF:PR.DS"],
  REPUDIATION: ["PCI-DSS:Req 10", "GDPR:Art. 5(2)", "ISO27001:A.8.15", "NIST-CSF:DE.CM", "SOC2:CC7.2"],
  INFORMATION_DISCLOSURE: ["GDPR:Art. 32", "ISO27001:A.8.24", "NIST-CSF:PR.DS"],
  DENIAL_OF_SERVICE: ["GDPR:Art. 32", "ISO27001:A.8.14", "NIST-CSF:PR.IR", "SOC2:A1.2"],
  ELEVATION_OF_PRIVILEGE: ["PCI-DSS:Req 7", "GDPR:Art. 32", "ISO27001:A.5.15", "ISO27001:A.8.2", "NIST-CSF:PR.AA", "SOC2:CC6.1"],
}

/** Pattern-specific additions, keyed by library id. */
const BY_PATTERN: Record<string, string[]> = {
  "stride.i.flow-eavesdropping": ["PCI-DSS:Req 4", "SOC2:CC6.7"],
  "stride.t.flow-integrity": ["PCI-DSS:Req 4", "SOC2:CC6.7"],
  "stride.i.datastore-exposure": ["PCI-DSS:Req 3"],
  "stride.i.secrets-handling": ["PCI-DSS:Req 8"],
  "stride.t.process-injection": ["PCI-DSS:Req 6"],
  "stride.i.process-error-leak": ["PCI-DSS:Req 6"],
  "linddun.l.store-linkage": ["GDPR:Art. 25", "ISO27001:A.5.34"],
  "linddun.i.store-reidentification": ["GDPR:Art. 25", "ISO27001:A.5.34"],
  "linddun.dd.flow-overcollection": ["GDPR:Art. 5(1)(c)", "GDPR:Art. 25", "ISO27001:A.5.34"],
  "linddun.dd.third-party-sharing": ["GDPR:Art. 28", "GDPR:Art. 44-49", "ISO27001:A.5.34"],
  "linddun.d.process-detecting": ["GDPR:Art. 25"],
  "linddun.nr.activity-logging": ["GDPR:Art. 5(1)(c)", "GDPR:Art. 25"],
  "linddun.u.user-control": ["GDPR:Art. 12-22", "ISO27001:A.5.34"],
  "linddun.nc.retention": ["GDPR:Art. 5(1)(e)", "ISO27001:A.5.34"],
  "ai.llm02.sensitive-disclosure": ["ISO27001:A.5.34"],
  "ai.llm05.output-handling": ["ISO27001:A.8.28", "PCI-DSS:Req 6"],
}

/** Privacy threats carry only privacy controls; STRIDE mapping would overstate them. */
const PRIVACY_ONLY = (t: string) => t.startsWith("GDPR:") || t === "ISO27001:A.5.34"

/**
 * GDPR applies where personal data is processed and PCI DSS inside the
 * cardholder-data environment, so those tags need the element's data context.
 * ISO 27001, NIST CSF and SOC 2 are organisation-wide control sets and apply
 * to every threat of the matching kind.
 */
export function complianceTagsFor(t: {
  framework: string
  strideCategory: StrideCategory | string
  libraryId: string | null
  dataContext?: { personal: boolean; payment: boolean }
}): string[] {
  const tags = new Set<string>(t.libraryId ? BY_PATTERN[t.libraryId] ?? [] : [])
  if (t.framework !== "LINDDUN") {
    for (const tag of BY_STRIDE[t.strideCategory as StrideCategory] ?? []) tags.add(tag)
  }
  const personal = t.framework === "LINDDUN" || !!t.dataContext?.personal
  const payment = !!t.dataContext?.payment
  let out = [...tags].filter((tag) => (tag.startsWith("GDPR:") ? personal : tag.startsWith("PCI-DSS:") ? payment : true))
  if (!personal) out = out.filter((tag) => tag !== "ISO27001:A.5.34")
  return t.framework === "LINDDUN" ? out.filter(PRIVACY_ONLY) : out
}

/** All tags belonging to a framework, for "filter by framework" queries. */
export function tagsForFramework(fw: string): string[] {
  return Object.keys(CONTROL_TITLES).filter((t) => t.startsWith(`${fw}:`))
}
