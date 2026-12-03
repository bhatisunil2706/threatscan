import { test } from "node:test"
import assert from "node:assert/strict"
import { buildDraftDfd, crossesBoundary, dfdSchema, mergeDfd, trustBoundaries } from "@/lib/analysis/dfd"
import { PAYMENTS } from "./fixtures"

test("draft DFD from topology is valid and deterministic", () => {
  const a = buildDraftDfd(PAYMENTS)
  const b = buildDraftDfd(PAYMENTS)
  assert.deepEqual(a, b)
  assert.ok(dfdSchema.safeParse(a).success)
})

test("service types map to element kinds and zones", () => {
  const dfd = buildDraftDfd(PAYMENTS)
  const byName = (n: string) => dfd.nodes.find((x) => x.name === n)!
  assert.equal(byName("Payments DB").kind, "datastore")
  assert.equal(byName("Payments DB").zoneId, "zone-internal")
  assert.equal(byName("Payments API").zoneId, "zone-dmz")
  assert.equal(byName("Stripe").kind, "external")
  assert.equal(byName("SendGrid").kind, "external")      // from externalDeps
  assert.ok(byName("Payments DB").tags?.includes("pii"))      // a flow into it carries PII
  assert.ok(!byName("Session Cache").tags?.includes("pii"))   // no personal data flows touch it
  assert.ok(byName("Payments API").tags?.includes("payment"))
  assert.equal(byName("Admin").tags?.includes("admin"), true)
})

test("users reach internet-facing services and boundaries are derived", () => {
  const dfd = buildDraftDfd(PAYMENTS)
  const userFlows = dfd.flows.filter((f) => f.from.startsWith("user-"))
  assert.equal(userFlows.length, 4) // 2 roles × 2 internet-facing services
  assert.ok(userFlows.every((f) => crossesBoundary(dfd, f)))
  const names = trustBoundaries(dfd).map((b) => b.name)
  assert.ok(names.some((n) => n.includes("Internet")))
})

test("schema rejects flows to missing elements", () => {
  const dfd = buildDraftDfd(PAYMENTS)
  const bad = { ...dfd, flows: [...dfd.flows, { id: "f-x", from: "nope", to: dfd.nodes[0].id, label: "x" }] }
  assert.equal(dfdSchema.safeParse(bad).success, false)
})

test("merge adds new nodes and keeps existing ids", () => {
  const base = buildDraftDfd(PAYMENTS)
  const merged = mergeDfd(base, {
    version: 1,
    source: "import",
    zones: [{ id: "zone-internal", name: "Internal network", trust: "trusted" }],
    nodes: [
      { id: "tf-db", name: "payments db", kind: "datastore", zoneId: "zone-internal", tags: ["secrets"] },
      { id: "tf-bucket", name: "Receipts Bucket", kind: "datastore", zoneId: "zone-internal" },
    ],
    flows: [{ id: "tf-f1", from: "tf-db", to: "tf-bucket", label: "exports" }],
  })
  const db = merged.nodes.find((n) => n.name === "Payments DB")!
  assert.equal(db.id, base.nodes.find((n) => n.name === "Payments DB")!.id)
  assert.ok(db.tags?.includes("secrets"))
  assert.ok(merged.nodes.some((n) => n.name === "Receipts Bucket" && n.position))
  assert.equal(merged.flows.length, base.flows.length + 1)
  assert.ok(dfdSchema.safeParse(merged).success)
})
