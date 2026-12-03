import { test } from "node:test"
import assert from "node:assert/strict"
import { dfdSchema } from "@/lib/analysis/dfd"
import { parseKubernetes, parseOpenApi, parseTerraform } from "@/lib/inputs"
import { resourceBlocks } from "@/lib/inputs/terraform"

const TF = `
# Lambda talks to DynamoDB and a public S3 bucket
resource "aws_lb" "public" {
  name     = "web"
  internal = false
}
resource "aws_lb" "private" {
  internal = true
}
resource "aws_lambda_function" "orders" {
  function_name = "orders"
  environment {
    variables = {
      TABLE  = aws_dynamodb_table.orders.name   # comment with { brace
      BUCKET = aws_s3_bucket.receipts.id
      NOTE   = "a string with } brace"
    }
  }
}
resource "aws_dynamodb_table" "orders" { name = "orders" }
resource "aws_s3_bucket" "receipts" { bucket = "receipts" }
resource "aws_s3_bucket_public_access_block" "receipts" {
  bucket            = aws_s3_bucket.receipts.id
  block_public_acls = false
}
resource "aws_db_instance" "legacy" {
  publicly_accessible = true
  storage_encrypted   = false
}
resource "random_id" "x" {}
`

test("terraform: blocks survive braces in strings and comments", () => {
  const blocks = resourceBlocks(TF)
  assert.equal(blocks.length, 8)
  assert.ok(blocks.find((b) => b.name === "orders" && b.type === "aws_lambda_function")!.body.includes("NOTE"))
})

test("terraform: resources, exposure and references", () => {
  const dfd = parseTerraform(TF)
  assert.ok(dfdSchema.safeParse(dfd).success)
  const by = (prefix: string) => dfd.nodes.find((n) => n.name.startsWith(prefix))!
  assert.equal(by("public (").internetFacing, true)
  assert.equal(by("private (").internetFacing, false)
  assert.equal(by("receipts").internetFacing, true)          // public access block
  assert.equal(by("legacy").internetFacing, true)
  assert.match(by("legacy").description!, /storage_encrypted = false/)
  const lambda = by("orders (Lambda")
  const targets = dfd.flows.filter((f) => f.from === lambda.id).map((f) => dfd.nodes.find((n) => n.id === f.to)!.name)
  assert.deepEqual(targets.sort(), ["orders (Database)", "receipts (Object storage)"])
  assert.ok(dfd.nodes.some((n) => n.name === "Internet user"))
  assert.equal(dfd.nodes.some((n) => n.name.startsWith("x")), false) // unmapped types ignored
})

const K8S = `
apiVersion: apps/v1
kind: Deployment
metadata: { name: web }
spec:
  template:
    metadata: { labels: { app: web } }
    spec:
      containers:
        - name: web
          image: ghcr.io/acme/web:1.2
          env:
            - { name: DATABASE_URL, value: "postgres://app@db:5432/app" }
            - { name: LLM_URL, value: "http://ollama.ai.svc.cluster.local:11434" }
---
apiVersion: apps/v1
kind: StatefulSet
metadata: { name: db }
spec:
  template:
    metadata: { labels: { app: db } }
    spec: { containers: [ { name: pg, image: "postgres:16" } ] }
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: ollama }
spec:
  template:
    metadata: { labels: { app: ollama } }
    spec: { containers: [ { name: ollama, image: "ollama/ollama" } ] }
---
apiVersion: v1
kind: Service
metadata: { name: web }
spec: { selector: { app: web } }
---
apiVersion: v1
kind: Service
metadata: { name: db }
spec: { selector: { app: db } }
---
apiVersion: v1
kind: Service
metadata: { name: ollama }
spec: { selector: { app: ollama } }
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: public }
spec:
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: web, port: { number: 80 } } }
`

test("kubernetes: workloads, ingress and env-based flows", () => {
  const dfd = parseKubernetes(K8S)
  assert.ok(dfdSchema.safeParse(dfd).success)
  const node = (n: string) => dfd.nodes.find((x) => x.name === n)!
  assert.equal(node("db").kind, "datastore")
  assert.ok(node("ollama").tags?.includes("llm"))
  const ingress = node("public (Ingress)")
  assert.equal(ingress.internetFacing, true)
  const flow = (a: string, b: string) => dfd.flows.find((f) => f.from === node(a).id && f.to === node(b).id)
  assert.ok(flow("public (Ingress)", "web"))
  assert.equal(flow("web", "db")?.encrypted, false)      // postgres:// is plaintext
  assert.ok(flow("web", "ollama"))
  assert.equal(dfd.flows.find((f) => f.to === ingress.id)?.encrypted, false) // no TLS section
})

const OAS = `
openapi: 3.0.3
info: { title: Customer API, version: "1" }
servers: [ { url: "https://api.example.com" } ]
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer }
  schemas:
    Customer:
      type: object
      properties:
        email: { type: string }
        address: { $ref: "#/components/schemas/Address" }
        password: { type: string }
    Address:
      type: object
      properties: { street: { type: string } }
security: [ { bearer: [] } ]
paths:
  /customers:
    get: { responses: { "200": { description: ok } } }
  /health:
    get: { security: [], responses: { "200": { description: ok } } }
  /admin/export:
    post: { responses: { "200": { description: ok } } }
`

test("openapi: auth, open operations and data classes", () => {
  const dfd = parseOpenApi(OAS)
  assert.ok(dfdSchema.safeParse(dfd).success)
  const api = dfd.nodes.find((n) => n.name === "Customer API")!
  assert.match(api.auth!, /bearer: http\/bearer/)
  assert.match(api.description!, /1 declare no security: GET \/health/)
  assert.ok(api.tags?.includes("pii") && api.tags?.includes("admin"))
  const flow = dfd.flows[0]
  assert.deepEqual([...flow.data!].sort(), ["Credentials", "PII"])
  assert.equal(flow.encrypted, true)
  assert.throws(() => parseOpenApi("hello: world"), /Not an OpenAPI/)
})
