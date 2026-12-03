import { test } from "node:test"
import assert from "node:assert/strict"
import { planMerge, type ExistingThreat } from "@/lib/analysis/persist"
import type { AnalysisThreat } from "@/lib/analysis/engine"
import { riskLevelFor, systemRiskScore } from "@/lib/analysis/risk"

const threat = (fingerprint: string, title = fingerprint): AnalysisThreat => ({
  dataContext: { personal: false, payment: false },
  fingerprint, title, framework: "STRIDE", category: "Spoofing", strideCategory: "SPOOFING",
  libraryId: fingerprint.split("@")[0], elementId: "n1", affectedComponent: "API",
  description: "", mitigation: "", likelihood: "High", impact: "High",
  riskLevel: "CRITICAL", riskScore: 9, cweIds: [], capecIds: [], references: [],
})
const existing = (id: string, over: Partial<ExistingThreat> = {}): ExistingThreat => ({
  id, title: id, fingerprint: null, isManual: false, mitigationStatus: "OPEN", assigneeId: null, jiraIssueKey: null, ...over,
})

test("matches by fingerprint, then by title for legacy threats", () => {
  const plan = planMerge(
    [existing("a", { fingerprint: "p1@n1" }), existing("b", { title: "Old Title" })],
    [threat("p1@n1"), threat("p2@n1", "old  title"), threat("p3@n1")]
  )
  assert.deepEqual(plan.update.map((u) => u.id).sort(), ["a", "b"])
  assert.deepEqual(plan.create.map((c) => c.fingerprint), ["p3@n1"])
})

test("removes only untouched stale threats; never manual ones", () => {
  const plan = planMerge(
    [
      existing("untouched", { fingerprint: "x@1" }),
      existing("assigned", { fingerprint: "y@1", assigneeId: "u1" }),
      existing("in-jira", { fingerprint: "z@1", jiraIssueKey: "SEC-1" }),
      existing("resolved", { fingerprint: "w@1", mitigationStatus: "RESOLVED" }),
      existing("manual", { isManual: true }),
    ],
    []
  )
  assert.deepEqual(plan.remove, ["untouched"])
  assert.deepEqual(plan.keptStale.sort(), ["assigned", "in-jira", "resolved"])
})

test("risk bands match the original prompt's rules", () => {
  assert.equal(riskLevelFor("High", "High"), "CRITICAL")
  assert.equal(riskLevelFor("High", "Medium"), "HIGH")
  assert.equal(riskLevelFor("Low", "High"), "MEDIUM")
  assert.equal(riskLevelFor("Medium", "Medium"), "MEDIUM")
  assert.equal(riskLevelFor("Low", "Medium"), "LOW")
})

test("system risk score ignores resolved threats and saturates", () => {
  assert.equal(systemRiskScore([]), 0)
  assert.equal(systemRiskScore([{ riskLevel: "CRITICAL", mitigationStatus: "RESOLVED" }]), 0)
  assert.equal(systemRiskScore([{ riskLevel: "CRITICAL", mitigationStatus: "OPEN" }]), 12)
  const many = Array.from({ length: 80 }, () => ({ riskLevel: "CRITICAL", mitigationStatus: "OPEN" }))
  assert.ok(systemRiskScore(many) <= 100 && systemRiskScore(many) > 99)
})
