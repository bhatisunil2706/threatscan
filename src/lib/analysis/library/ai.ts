/**
 * AI security patterns: OWASP Top 10 for LLM Applications (2025) and
 * MITRE ATLAS techniques. They fire on elements tagged llm, agent, model,
 * training-data or vector-store.
 */

import type { Dfd, DfdNode } from "@/lib/analysis/dfd"
import type { ElementRef, Reference, ThreatPattern } from "./types"

const LLM = (id: string, title: string): Reference => ({ source: "OWASP LLM Top 10 2025", id, title })
const ATLAS = (id: string, title: string): Reference => ({ source: "MITRE ATLAS", id, title })

const node = (el: ElementRef) => (el.type === "node" ? el.node : null)

function receivesUntrustedInput(dfd: Dfd, n: DfdNode): boolean {
  return (
    !!n.internetFacing ||
    dfd.flows.some((f) => {
      if (f.to !== n.id) return false
      const src = dfd.nodes.find((x) => x.id === f.from)
      if (!src) return false
      const zone = dfd.zones.find((z) => z.id === src.zoneId)
      return src.kind === "external" || zone?.trust === "untrusted" || !!src.internetFacing
    })
  )
}

function readsRetrievedContent(dfd: Dfd, n: DfdNode): boolean {
  return dfd.flows.some((f) => {
    if (f.to !== n.id) return false
    const src = dfd.nodes.find((x) => x.id === f.from)
    return !!src && (src.tags?.includes("vector-store") || src.kind === "datastore" || src.tags?.includes("third-party") === true)
  })
}

function outputFeedsSomething(dfd: Dfd, n: DfdNode): boolean {
  return dfd.flows.some((f) => f.from === n.id)
}

function nearPersonalData(dfd: Dfd, n: DfdNode): boolean {
  if (n.tags?.includes("pii")) return true
  const neighbours = dfd.flows.filter((f) => f.from === n.id || f.to === n.id).map((f) => (f.from === n.id ? f.to : f.from))
  return neighbours.some((id) => dfd.nodes.find((x) => x.id === id)?.tags?.includes("pii"))
}

export const AI_PATTERNS: ThreatPattern[] = [
  {
    id: "ai.llm01.direct-injection",
    framework: "AI",
    category: "LLM01 Prompt injection",
    stride: "TAMPERING",
    kinds: ["process", "external"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && receivesUntrustedInput(dfd, node(el)!),
    title: "Prompt injection and jailbreaks against {name}",
    description:
      "Users can send instructions that override the system prompt of {name}, making it ignore its rules, reveal data or misuse its tools.",
    mitigation:
      "Keep system instructions and user content in separate message roles, constrain what the model can do (least-privilege tools, output schemas), filter inputs and outputs, and never rely on the prompt alone for authorisation.",
    likelihood: "High",
    impact: "Medium",
    cwe: ["CWE-1427"],
    capec: [],
    refs: [LLM("LLM01", "Prompt Injection"), ATLAS("AML.T0051", "LLM Prompt Injection"), ATLAS("AML.T0054", "LLM Jailbreak")],
  },
  {
    id: "ai.llm01.indirect-injection",
    framework: "AI",
    category: "LLM01 Prompt injection",
    stride: "TAMPERING",
    kinds: ["process", "external"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && readsRetrievedContent(dfd, node(el)!),
    title: "Indirect prompt injection through content {name} reads",
    description:
      "{name} processes documents, web pages, emails or retrieved chunks; instructions hidden in that content are followed as if they came from the operator.",
    mitigation:
      "Treat retrieved content as untrusted data: mark it clearly in the prompt, strip or neutralise instructions, restrict which sources can be retrieved, and require confirmation before any action triggered by retrieved content.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-1427"],
    capec: [],
    refs: [LLM("LLM01", "Prompt Injection"), ATLAS("AML.T0051", "LLM Prompt Injection")],
  },
  {
    id: "ai.llm02.sensitive-disclosure",
    framework: "AI",
    category: "LLM02 Sensitive information disclosure",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process", "external"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && nearPersonalData(dfd, node(el)!),
    title: "{name} reveals sensitive data in its responses",
    description:
      "Personal or confidential data placed in the context of {name} (or used to fine-tune it) can come back out in answers to other users or in logs kept by the model provider.",
    mitigation:
      "Only put data the current user may see into the context, redact personal data before sending it to the model, check provider retention and training settings, and scan outputs for sensitive patterns.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-200"],
    capec: [],
    refs: [LLM("LLM02", "Sensitive Information Disclosure"), ATLAS("AML.T0057", "LLM Data Leakage")],
  },
  {
    id: "ai.llm03.supply-chain",
    framework: "AI",
    category: "LLM03 Supply chain",
    stride: "TAMPERING",
    kinds: ["process", "external", "datastore"],
    anyTags: ["model", "llm"],
    title: "Compromised model or AI dependency in {name}",
    description:
      "Third-party models, adapters, model hubs or AI libraries used by {name} can be tampered with or carry malicious serialized code.",
    mitigation:
      "Pin and verify model and package versions, prefer safe formats (e.g. safetensors) over pickle, scan artifacts, and track models in an inventory with their provenance.",
    likelihood: "Low",
    impact: "High",
    cwe: ["CWE-1357", "CWE-502"],
    capec: [],
    refs: [LLM("LLM03", "Supply Chain"), ATLAS("AML.T0010", "ML Supply Chain Compromise")],
  },
  {
    id: "ai.llm04.poisoning",
    framework: "AI",
    category: "LLM04 Data and model poisoning",
    stride: "TAMPERING",
    kinds: ["datastore", "process"],
    anyTags: ["training-data", "model"],
    title: "Poisoned training or fine-tuning data in {name}",
    description:
      "Whoever can influence the data in {name} can plant backdoors or bias the model's behaviour in ways that are hard to detect after training.",
    mitigation:
      "Control and log who can write training data, validate and de-duplicate sources, keep dataset versions with hashes, and evaluate models against held-out and adversarial test sets before release.",
    likelihood: "Low",
    impact: "High",
    cwe: [],
    capec: [],
    refs: [LLM("LLM04", "Data and Model Poisoning"), ATLAS("AML.T0020", "Poison Training Data")],
  },
  {
    id: "ai.llm05.output-handling",
    framework: "AI",
    category: "LLM05 Improper output handling",
    stride: "TAMPERING",
    kinds: ["process"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && outputFeedsSomething(dfd, node(el)!),
    title: "Unvalidated model output from {name} reaches other components",
    description:
      "Text produced by {name} is passed on (rendered as HTML, used in queries, shell commands or API calls) without validation, so injected output becomes XSS, SQL injection or command execution downstream.",
    mitigation:
      "Treat model output as untrusted input: validate against a schema, encode for the destination context, use parameterised queries, and never execute it directly.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-1426", "CWE-116"],
    capec: [],
    refs: [LLM("LLM05", "Improper Output Handling")],
  },
  {
    id: "ai.llm06.excessive-agency",
    framework: "AI",
    category: "LLM06 Excessive agency",
    stride: "ELEVATION_OF_PRIVILEGE",
    kinds: ["process"],
    anyTags: ["agent"],
    title: "Excessive agency of {name}",
    description:
      "{name} can call tools or APIs with more permissions, functions or autonomy than its task needs, so a manipulated or mistaken model can take damaging actions.",
    mitigation:
      "Give the agent only the tools it needs with narrowly scoped credentials acting as the end user, require human approval for irreversible or high-impact actions, and log every tool call.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-250"],
    capec: [],
    refs: [LLM("LLM06", "Excessive Agency"), ATLAS("AML.T0053", "LLM Plugin Compromise")],
  },
  {
    id: "ai.llm07.system-prompt-leakage",
    framework: "AI",
    category: "LLM07 System prompt leakage",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process", "external"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && receivesUntrustedInput(dfd, node(el)!),
    title: "System prompt of {name} can be extracted",
    description:
      "Users can coax {name} into revealing its system prompt, including business rules, internal names or credentials placed there.",
    mitigation:
      "Keep secrets and authorisation logic out of prompts entirely, enforce rules in code, and assume the system prompt will become public.",
    likelihood: "High",
    impact: "Low",
    cwe: ["CWE-200"],
    capec: [],
    refs: [LLM("LLM07", "System Prompt Leakage"), ATLAS("AML.T0056", "LLM Meta Prompt Extraction")],
  },
  {
    id: "ai.llm08.vector-store",
    framework: "AI",
    category: "LLM08 Vector and embedding weaknesses",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["datastore", "process"],
    anyTags: ["vector-store"],
    title: "Cross-tenant leakage or poisoning through {name}",
    description:
      "Embeddings in {name} without per-tenant or per-user access filters let retrieval return other people's documents; writable sources let attackers plant content that steers answers.",
    mitigation:
      "Enforce access control in the retrieval query (tenant and permission filters), partition indexes per tenant where possible, and validate and attribute every ingested source.",
    likelihood: "Medium",
    impact: "High",
    cwe: ["CWE-284"],
    capec: [],
    refs: [LLM("LLM08", "Vector and Embedding Weaknesses")],
  },
  {
    id: "ai.llm09.misinformation",
    framework: "AI",
    category: "LLM09 Misinformation",
    stride: "TAMPERING",
    kinds: ["process"],
    anyTags: ["llm", "agent"],
    when: (el, dfd) => !!node(el) && outputFeedsSomething(dfd, node(el)!),
    title: "Decisions rely on unverified answers from {name}",
    description:
      "Plausible but wrong output from {name} (hallucinated facts, code, citations) is acted on by users or downstream systems without verification.",
    mitigation:
      "Ground answers in retrieved sources and show citations, add automated checks for critical facts, and keep a person in the loop where errors are costly.",
    likelihood: "Medium",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [LLM("LLM09", "Misinformation")],
  },
  {
    id: "ai.llm10.unbounded-consumption",
    framework: "AI",
    category: "LLM10 Unbounded consumption",
    stride: "DENIAL_OF_SERVICE",
    kinds: ["process", "external"],
    anyTags: ["llm", "agent", "model"],
    when: (el, dfd) => !!node(el) && receivesUntrustedInput(dfd, node(el)!),
    title: "Cost and capacity exhaustion through {name}",
    description:
      "Long or numerous requests to {name} drive token and compute costs up and can exhaust quotas, denying service to everyone else.",
    mitigation:
      "Set per-user rate limits and token budgets, cap input and output length, set spend alerts and hard limits with the provider, and time out long generations.",
    likelihood: "High",
    impact: "Medium",
    cwe: ["CWE-770"],
    capec: [],
    refs: [LLM("LLM10", "Unbounded Consumption"), ATLAS("AML.T0029", "Denial of ML Service"), ATLAS("AML.T0034", "Cost Harvesting")],
  },
  {
    id: "ai.model-extraction",
    framework: "AI",
    category: "Model theft",
    stride: "INFORMATION_DISCLOSURE",
    kinds: ["process"],
    anyTags: ["model"],
    when: (el, dfd) => !!node(el) && receivesUntrustedInput(dfd, node(el)!),
    title: "Model behaviour or data extracted through {name}",
    description:
      "Systematic queries to {name} can reconstruct a proprietary model or infer whether specific records were in its training data.",
    mitigation:
      "Rate-limit and monitor query patterns, return only the outputs callers need (no raw scores or logits), and consider differential privacy for sensitive training data.",
    likelihood: "Low",
    impact: "Medium",
    cwe: [],
    capec: [],
    refs: [ATLAS("AML.T0024", "Exfiltration via ML Inference API")],
  },
]
