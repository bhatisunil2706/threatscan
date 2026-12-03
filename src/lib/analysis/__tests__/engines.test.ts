import { test } from "node:test"
import assert from "node:assert/strict"
import type { Dfd } from "@/lib/analysis/dfd"
import { enumerateCandidates } from "@/lib/analysis/candidates"
import { ENGINES } from "@/lib/analysis/library"
import { buildDraftDfd } from "@/lib/analysis/dfd"
import { PAYMENTS } from "./fixtures"

const RAG: Dfd = {
  version: 1,
  source: "manual",
  zones: [
    { id: "zone-internet", name: "Internet", trust: "untrusted" },
    { id: "zone-internal", name: "Internal", trust: "trusted" },
    { id: "zone-third-party", name: "Third parties", trust: "untrusted" },
  ],
  nodes: [
    { id: "user", name: "Customer", kind: "external", zoneId: "zone-internet" },
    { id: "bot", name: "Support Assistant", kind: "process", zoneId: "zone-internal", internetFacing: true, tags: ["llm", "agent", "api"] },
    { id: "kb", name: "Knowledge Index", kind: "datastore", zoneId: "zone-internal", tags: ["vector-store"] },
    { id: "crm", name: "CRM", kind: "datastore", zoneId: "zone-internal", tags: ["pii"] },
    { id: "llm", name: "Model Provider", kind: "external", zoneId: "zone-third-party", tags: ["llm", "third-party"] },
  ],
  flows: [
    { id: "f1", from: "user", to: "bot", label: "chat", data: ["PII"] },
    { id: "f2", from: "kb", to: "bot", label: "retrieved chunks" },
    { id: "f3", from: "bot", to: "crm", label: "update ticket", data: ["PII"] },
    { id: "f4", from: "bot", to: "llm", label: "prompt", data: ["PII"] },
  ],
}

const ids = (dfd: Dfd, fw: Parameters<typeof enumerateCandidates>[1], el?: string) =>
  enumerateCandidates(dfd, fw).filter((c) => !el || c.elementId === el).map((c) => c.pattern.id)

test("every pattern id is unique and namespaced by framework", () => {
  const all = Object.values(ENGINES).flatMap((e) => e.patterns)
  assert.equal(new Set(all.map((p) => p.id)).size, all.length)
  for (const p of all) {
    const prefix = { STRIDE: "stride.", LINDDUN: "linddun.", AI: "ai." }[p.framework]
    assert.ok(p.id.startsWith(prefix), p.id)
    assert.ok(p.cwe.every((c) => /^CWE-\d+$/.test(c)), p.id)
    assert.ok(p.capec.every((c) => /^CAPEC-\d+$/.test(c)), p.id)
  }
})

test("AI engine fires on the assistant, not on ordinary services", () => {
  const bot = ids(RAG, ["AI"], "bot")
  for (const want of ["ai.llm01.direct-injection", "ai.llm01.indirect-injection", "ai.llm02.sensitive-disclosure", "ai.llm05.output-handling", "ai.llm06.excessive-agency", "ai.llm10.unbounded-consumption"]) {
    assert.ok(bot.includes(want), want)
  }
  assert.ok(ids(RAG, ["AI"], "kb").includes("ai.llm08.vector-store"))
  assert.equal(ids(buildDraftDfd(PAYMENTS), ["AI"]).length, 0)
})

test("privacy engine needs personal data", () => {
  const rag = ids(RAG, ["LINDDUN"])
  assert.ok(rag.includes("linddun.dd.third-party-sharing"))   // PII to the model provider
  assert.ok(rag.includes("linddun.nc.retention"))              // CRM holds PII
  assert.ok(rag.includes("linddun.u.user-control"))
  const noPersonal: Dfd = { ...RAG, nodes: RAG.nodes.map((n) => ({ ...n, tags: (n.tags ?? []).filter((t) => t !== "pii") })), flows: RAG.flows.map((f) => ({ ...f, data: [] })) }
  assert.equal(ids(noPersonal, ["LINDDUN"]).length, 0)
})
