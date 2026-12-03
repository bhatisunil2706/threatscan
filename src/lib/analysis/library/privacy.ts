/**
 * Privacy patterns (LINDDUN).
 *
 * LINDDUN categories: Linking, Identifying, Non-repudiation, Detecting,
 * Data disclosure, Unawareness & unintervenability, Non-compliance.
 * Patterns only fire where personal data is present: an element tagged "pii",
 * or a flow whose data classes look personal.
 */

import type { Dfd, DfdNode } from "@/lib/analysis/dfd"
import type { ElementRef, Reference, ThreatPattern } from "./types"

const PERSONAL = /pii|personal|customer|user|email|phone|address|health|phi|location|biometric|kyc/i

const L = (id: string, title: string): Reference => ({ source: "LINDDUN", id, title })
const LINKING = L("L", "Linking")
const IDENTIFYING = L("I", "Identifying")
const NON_REPUDIATION = L("Nr", "Non-repudiation")
const DETECTING = L("D", "Detecting")
const DATA_DISCLOSURE = L("Dd", "Data disclosure")
const UNAWARENESS = L("U", "Unawareness & unintervenability")
const NON_COMPLIANCE = L("Nc", "Non-compliance")

const node = (el: ElementRef) => (el.type === "node" ? el.node : null)

function hasPersonalData(dfd: Dfd): boolean {
  return (
    dfd.nodes.some((n) => n.tags?.includes("pii")) ||
    dfd.flows.some((f) => (f.data ?? []).some((d) => PERSONAL.test(d)))
  )
}

function touchesPersonalData(dfd: Dfd, n: DfdNode): boolean {
  if (n.tags?.includes("pii")) return true
  return dfd.flows.some(
    (f) => (f.from === n.id || f.to === n.id) && (f.data ?? []).some((d) => PERSONAL.test(d))
  )
}

const personalNode = (el: ElementRef, dfd: Dfd) => !!node(el) && touchesPersonalData(dfd, node(el)!)

function isPersonalFlow(el: ElementRef): boolean {
  return el.type === "flow" && ((el.flow.data ?? []).some((d) => PERSONAL.test(d)) || PERSONAL.test(el.flow.label))
}

export const PRIVACY_PATTERNS: ThreatPattern[] = [
  {
    id: "linddun.l.store-linkage",
    framework: "LINDDUN",
    category: "Linking",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["datastore"],
    when: personalNode,
    title: "Records in {name} can be linked across contexts",
    description:
      "Stable identifiers (user IDs, emails, device IDs) shared between {name} and other stores or exports let someone combine data from separate contexts into a fuller profile of a person than any single purpose needs.",
    mitigation:
      "Use separate pseudonymous identifiers per purpose or tenant, avoid reusing email or phone as join keys, and aggregate or strip identifiers from analytics exports.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [LINKING],
  },
  {
    id: "linddun.i.store-reidentification",
    framework: "LINDDUN",
    category: "Identifying",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["datastore"],
    when: personalNode,
    title: "People can be re-identified from data in {name}",
    description:
      "Even without names, combinations of attributes in {name} (location, timestamps, rare values) can single out individuals, including in copies used for testing or analytics.",
    mitigation:
      "Minimise quasi-identifiers, apply generalisation or k-anonymity to analytical copies, and never copy production personal data into test environments.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: ["CWE-359"],
    capec: [],
    refs: [IDENTIFYING],
  },
  {
    id: "linddun.dd.flow-overcollection",
    framework: "LINDDUN",
    category: "Data disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["flow"],
    when: (el) => isPersonalFlow(el),
    title: "More personal data than needed on {name}",
    description:
      "The flow {name} carries personal data; sending whole records where a few fields would do increases exposure at every hop and in every log along the way.",
    mitigation:
      "Define the minimum fields each consumer needs, project responses to those fields, and keep personal data out of URLs, query strings and debug logs.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: ["CWE-359"],
    capec: [],
    refs: [DATA_DISCLOSURE],
  },
  {
    id: "linddun.dd.third-party-sharing",
    framework: "LINDDUN",
    category: "Data disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["external"],
    anyTags: ["third-party"],
    when: (el, dfd) =>
      !!node(el) &&
      dfd.flows.some(
        (f) => f.to === node(el)!.id && ((f.data ?? []).some((d) => PERSONAL.test(d)) || PERSONAL.test(f.label))
      ),
    title: "Personal data shared with {name}",
    description:
      "Personal data is sent to {name}, which then processes it under its own controls and retention, possibly in other jurisdictions.",
    mitigation:
      "Share only the fields {name} needs, put a data processing agreement in place, check where it stores data, and record the transfer in your records of processing.",
    likelihood: "High",
    impact: "Medium",
    cwe: ["CWE-359"],
    capec: [],
    refs: [DATA_DISCLOSURE, NON_COMPLIANCE],
  },
  {
    id: "linddun.d.process-detecting",
    framework: "LINDDUN",
    category: "Detecting",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process"],
    anyTags: ["auth", "api", "web"],
    when: (el, dfd) => !!node(el) && (node(el)!.internetFacing || node(el)!.tags?.includes("auth") === true) && hasPersonalData(dfd),
    title: "Whether someone uses the service can be detected through {name}",
    description:
      "Different responses or timings from {name} for known and unknown accounts (login, sign-up, password reset, lookup endpoints) reveal whether a person has an account, which can itself be sensitive.",
    mitigation:
      "Return identical responses and similar timings for existing and non-existing accounts, and rate-limit lookup-style endpoints.",
    likelihood: "Medium",
    impact: "Low",
    cwe: ["CWE-204"],
    capec: [],
    refs: [DETECTING],
  },
  {
    id: "linddun.nr.activity-logging",
    framework: "LINDDUN",
    category: "Non-repudiation",
    stride: "REPUDIATION",
    kinds: ["datastore", "process"],
    anyTags: ["logging"],
    when: (_el, dfd) => hasPersonalData(dfd),
    title: "Detailed activity records in {name} tie people to actions",
    description:
      "{name} keeps detailed, attributable records of what people did. Where users should be able to act without a permanent trace (e.g. browsing sensitive content), this becomes a privacy harm if exposed or subpoenaed.",
    mitigation:
      "Log only what security and operations need, separate identities from behavioural logs, and set short retention for activity data.",
    likelihood: "Low",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [NON_REPUDIATION],
  },
  {
    id: "linddun.u.user-control",
    framework: "LINDDUN",
    category: "Unawareness & unintervenability",
    stride: "REPUDIATION",
    kinds: ["external"],
    when: (el, dfd) => !!node(el) && !node(el)!.tags?.includes("third-party") && hasPersonalData(dfd),
    title: "{name} cannot see or control their personal data",
    description:
      "People in the {name} role may not know what is collected about them or be able to access, correct, export or delete it, and consent may not be recorded.",
    mitigation:
      "Provide a privacy notice at collection, self-service access/export/deletion (or a tracked request process), and record consent with its version and time.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [UNAWARENESS],
  },
  {
    id: "linddun.nc.retention",
    framework: "LINDDUN",
    category: "Non-compliance",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["datastore"],
    when: personalNode,
    title: "No enforced retention for personal data in {name}",
    description:
      "Personal data in {name} is kept indefinitely unless a retention rule removes it, which breaches storage-limitation requirements and enlarges the impact of any breach.",
    mitigation:
      "Define retention per data category, enforce it with scheduled deletion (including backups), and document it in the records of processing.",
    likelihood: "High",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [NON_COMPLIANCE],
  },
]
