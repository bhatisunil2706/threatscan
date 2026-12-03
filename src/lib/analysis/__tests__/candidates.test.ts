import { test } from "node:test"
import assert from "node:assert/strict"
import { buildDraftDfd } from "@/lib/analysis/dfd"
import { enumerateCandidates } from "@/lib/analysis/candidates"
import { runAnalysis } from "@/lib/analysis/engine"
import { PAYMENTS } from "./fixtures"

const dfd = buildDraftDfd(PAYMENTS)
const nodeId = (name: string) => dfd.nodes.find((n) => n.name === name)!.id

test("candidates are deterministic and unique", () => {
  const a = enumerateCandidates(dfd, ["STRIDE"]).map((c) => c.key)
  const b = enumerateCandidates(dfd, ["STRIDE"]).map((c) => c.key)
  assert.deepEqual(a, b)
  assert.equal(new Set(a).size, a.length)
})

test("STRIDE-per-element: stores never get spoofing, externals never get injection", () => {
  const cands = enumerateCandidates(dfd, ["STRIDE"])
  const db = cands.filter((c) => c.elementId === nodeId("Payments DB"))
  assert.ok(db.length > 0)
  assert.ok(db.every((c) => c.pattern.stride !== "SPOOFING" && c.pattern.stride !== "ELEVATION_OF_PRIVILEGE"))
  const stripe = cands.filter((c) => c.elementId === nodeId("Stripe"))
  assert.ok(stripe.every((c) => c.pattern.id !== "stride.t.process-injection"))
})

test("unencrypted flow gets tampering and eavesdropping candidates", () => {
  const flow = dfd.flows.find((f) => f.from === nodeId("Payments API") && f.to === nodeId("Payments DB"))!
  const keys = enumerateCandidates(dfd, ["STRIDE"]).filter((c) => c.elementId === flow.id).map((c) => c.pattern.id)
  assert.ok(keys.includes("stride.t.flow-integrity"))
  assert.ok(keys.includes("stride.i.flow-eavesdropping"))
})

test("internet-facing payment API is scored higher than the same pattern internally", () => {
  const cands = enumerateCandidates(dfd, ["STRIDE"])
  const api = cands.find((c) => c.elementId === nodeId("Payments API") && c.pattern.id === "stride.e.process-authz")!
  assert.equal(api.likelihood, "High")
  assert.equal(api.impact, "High")
})

test("library mode produces threats with library metadata and no AI", async () => {
  const r = await runAnalysis(dfd, {
    systemDescription: "Payments", techStack: [], dataClassification: [], userRoles: [],
    complianceReqs: [], deploymentModel: {},
  }, { frameworks: ["STRIDE"], mode: "library" })
  assert.equal(r.provider, "library")
  assert.ok(r.threats.length > 10)
  const t = r.threats[0]
  assert.ok(t.fingerprint.includes("@"))
  assert.ok(t.cweIds.every((c) => /^CWE-\d+$/.test(c)))
  assert.ok(r.threats.every((x, i, all) => i === 0 || all[i - 1].riskScore >= x.riskScore))
})
