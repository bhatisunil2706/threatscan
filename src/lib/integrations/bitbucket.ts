/**
 * bitbucket.ts
 *
 * Bitbucket Cloud API client + repository file parsers for auto-detecting
 * tech stack, services, auth mechanisms, and deployment model from a repo.
 *
 * Auth: Bitbucket App Password (username + token) via HTTP Basic Auth.
 * API:  Bitbucket REST API 2.0  (https://api.bitbucket.org/2.0)
 */

import { prisma } from "@/lib/prisma"

// ─── Types ────────────────────────────────────────────────────────────────────

export type BitbucketSettings = {
  username: string
  appPassword: string
  workspace: string
  /** Shared secret for repository webhooks (PR checks, drift alerts) */
  webhookSecret?: string
}

export type BitbucketRepo = {
  slug: string
  fullName: string
  description: string
  mainBranch: string
  isPrivate: boolean
  updatedOn: string
  projectKey?: string
}

export type BitbucketProject = {
  key: string
  name: string
  description: string
  repoCount: number
}

export type ServiceNode = {
  name: string
  type: string
  internetFacing: boolean
  auth: string
  description: string
}

export type ServiceConnection = {
  from: string
  to: string
  protocol: string
  dataTransferred: string
  encrypted: boolean
}

export type ScanResult = {
  services: ServiceNode[]
  connections: ServiceConnection[]
  techStack: string[]
  externalDeps: string[]
  authMechanisms: string[]
  dataClassification: string[]
  deploymentModel: { environment: string; hosting: string; region: string }
  filesScanned: string[]
  repoUrl: string
  // Deep scan additions
  readmeContent?: string
  codeContext?: string
  contextFilesRead?: string[]
}

// ─── Credentials loader ───────────────────────────────────────────────────────

export async function getBitbucketSettings(): Promise<BitbucketSettings | null> {
  const row = await prisma.integration.findFirst({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    where: { projectId: null, type: "BITBUCKET" as any, enabled: true },
  })
  if (!row?.settings) return null
  const s = row.settings as Record<string, string>
  if (!s.username || !s.appPassword || !s.workspace) return null
  return { username: s.username, appPassword: s.appPassword, workspace: s.workspace, webhookSecret: s.webhookSecret || undefined }
}

// ─── Bitbucket API helpers ────────────────────────────────────────────────────

function authHeader(settings: BitbucketSettings): string {
  return "Basic " + Buffer.from(`${settings.username}:${settings.appPassword}`).toString("base64")
}

const BB_API = "https://api.bitbucket.org/2.0"

// ─── Input validation for values placed in Bitbucket API URLs ────────────────
// Repo slugs, workspace ids and project keys are interpolated into URL paths and
// BBQL queries, so they must never carry "/", "..", quotes or other syntax.

const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const PROJECT_KEY_RE = /^[A-Za-z0-9_]{1,50}$/

export function isValidRepoSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !slug.includes("..")
}

export function isValidProjectKey(key: string): boolean {
  return PROJECT_KEY_RE.test(key)
}

function slugSegment(value: string, what: string): string {
  if (!isValidRepoSlug(value)) throw new Error(`Invalid Bitbucket ${what}`)
  return value
}

/** Encode a repo file path one segment at a time; reject traversal. */
function encodeRepoPath(path: string): string {
  const parts = path.split("/").filter((p) => p.length > 0)
  if (parts.some((p) => p === "." || p === "..")) throw new Error("Invalid repository path")
  return parts.map(encodeURIComponent).join("/")
}

function repoBase(settings: BitbucketSettings, repoSlug: string): string {
  return `${BB_API}/repositories/${slugSegment(settings.workspace, "workspace")}/${slugSegment(repoSlug, "repository slug")}`
}

async function bbFetch(url: string, settings: BitbucketSettings): Promise<Response> {
  return fetch(url, {
    headers: {
      Authorization: authHeader(settings),
      Accept: "application/json",
    },
  })
}

/** Fetch a file's raw text content from a repo. Returns null if not found. */
async function fetchFile(
  settings: BitbucketSettings,
  repoSlug: string,
  branch: string,
  path: string
): Promise<string | null> {
  const url = `${repoBase(settings, repoSlug)}/src/${encodeURIComponent(branch)}/${encodeRepoPath(path)}`
  const res = await bbFetch(url, settings)
  if (!res.ok) return null
  return res.text()
}

/** List directory entries at a path. Returns [] on error. */
async function listDir(
  settings: BitbucketSettings,
  repoSlug: string,
  branch: string,
  path = ""
): Promise<Array<{ path: string; type: "commit_file" | "commit_directory" }>> {
  const url = `${repoBase(settings, repoSlug)}/src/${encodeURIComponent(branch)}/${encodeRepoPath(path)}?pagelen=100`
  const res = await bbFetch(url, settings)
  if (!res.ok) return []
  const data = await res.json()
  return (data.values ?? []) as Array<{ path: string; type: "commit_file" | "commit_directory" }>
}

// ─── Provider-neutral reader ─────────────────────────────────────────────────

export type RepoEntry = { path: string; type: "commit_file" | "commit_directory" }

/** What the scanner needs from a Git host: read a file, list a directory. */
export interface RepoReader {
  readFile(path: string): Promise<string | null>
  listDir(path: string): Promise<RepoEntry[]>
  repoUrl: string
}

export function bitbucketReader(settings: BitbucketSettings, repoSlug: string, branch: string): RepoReader {
  return {
    readFile: (path) => fetchFile(settings, repoSlug, branch, path),
    listDir: (path) => listDir(settings, repoSlug, branch, path),
    repoUrl: `https://bitbucket.org/${slugSegment(settings.workspace, "workspace")}/${slugSegment(repoSlug, "repository slug")}`,
  }
}

// ─── Repo listing ─────────────────────────────────────────────────────────────

export async function listRepositories(settings: BitbucketSettings): Promise<BitbucketRepo[]> {
  const allRepos: BitbucketRepo[] = []
  // Paginate through all pages — Bitbucket max pagelen is 100
  let nextUrl: string | null =
    `${BB_API}/repositories/${slugSegment(settings.workspace, "workspace")}?pagelen=100&sort=-updated_on` +
    `&fields=values.slug,values.full_name,values.description,values.mainbranch,values.is_private,values.updated_on,next`

  while (nextUrl) {
    const res = await bbFetch(nextUrl, settings)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Bitbucket API error ${res.status}: ${text.slice(0, 200)}`)
    }
    const data = await res.json()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page = (data.values ?? []).map((r: any) => ({
      slug: r.slug,
      fullName: r.full_name,
      description: r.description ?? "",
      mainBranch: r.mainbranch?.name ?? "main",
      isPrivate: r.is_private ?? true,
      updatedOn: r.updated_on ?? "",
      projectKey: r.project?.key ?? undefined,
    }))
    allRepos.push(...page)
    // `next` is the full URL to the next page; absent on the last page
    nextUrl = data.next ?? null
  }

  return allRepos
}

// ─── Project listing ──────────────────────────────────────────────────────────

/**
 * List all Bitbucket Projects in the configured workspace.
 * Uses the /2.0/workspaces/{workspace}/projects endpoint.
 */
export async function listProjects(settings: BitbucketSettings): Promise<BitbucketProject[]> {
  const allProjects: BitbucketProject[] = []
  let nextUrl: string | null =
    `${BB_API}/workspaces/${slugSegment(settings.workspace, "workspace")}/projects?pagelen=100` +
    `&fields=values.key,values.name,values.description,next`

  while (nextUrl) {
    const res = await bbFetch(nextUrl, settings)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Bitbucket projects API error ${res.status}: ${text.slice(0, 200)}`)
    }
    const data = await res.json()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page = (data.values ?? []).map((p: any) => ({
      key: p.key,
      name: p.name,
      description: p.description ?? "",
      repoCount: 0, // filled in by the caller if needed
    }))
    allProjects.push(...page)
    nextUrl = data.next ?? null
  }

  return allProjects
}

/**
 * List repos belonging to a specific Bitbucket project key.
 * Uses the q= filter on the workspace repositories endpoint.
 */
export async function listRepositoriesByProject(
  settings: BitbucketSettings,
  projectKey: string
): Promise<BitbucketRepo[]> {
  if (!isValidProjectKey(projectKey)) throw new Error("Invalid Bitbucket project key")
  const allRepos: BitbucketRepo[] = []
  const q = encodeURIComponent(`project.key="${projectKey}"`)
  let nextUrl: string | null =
    `${BB_API}/repositories/${slugSegment(settings.workspace, "workspace")}?pagelen=100&q=${q}&sort=-updated_on` +
    `&fields=values.slug,values.full_name,values.description,values.mainbranch,values.is_private,values.updated_on,values.project,next`

  while (nextUrl) {
    const res = await bbFetch(nextUrl, settings)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Bitbucket API error ${res.status}: ${text.slice(0, 200)}`)
    }
    const data = await res.json()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page = (data.values ?? []).map((r: any) => ({
      slug: r.slug,
      fullName: r.full_name,
      description: r.description ?? "",
      mainBranch: r.mainbranch?.name ?? "main",
      isPrivate: r.is_private ?? true,
      updatedOn: r.updated_on ?? "",
      projectKey: r.project?.key ?? projectKey,
    }))
    allRepos.push(...page)
    nextUrl = data.next ?? null
  }

  return allRepos
}

export type MultiRepoScanResult = {
  repos: Array<{
    slug: string
    fullName: string
    branch: string
    codeContext: string
    contextFilesRead: string[]
    readmeContent?: string
  }>
  combinedCodeContext: string
  allContextFiles: string[]
}

/**
 * Scan multiple repos in parallel (capped at 5 concurrent).
 * Each repo is scanned on its own default branch.
 * Used for Bitbucket-project-level diagram generation.
 */
export async function scanMultipleRepos(
  settings: BitbucketSettings,
  repos: BitbucketRepo[],
  deepScan = true
): Promise<MultiRepoScanResult> {
  // Cap at 10 repos to avoid excessively long prompts
  const capped = repos.slice(0, 10)

  // Run up to 5 in parallel
  const CONCURRENCY = 5
  const results: MultiRepoScanResult["repos"] = []

  for (let i = 0; i < capped.length; i += CONCURRENCY) {
    const batch = capped.slice(i, i + CONCURRENCY)
    const batchResults = await Promise.allSettled(
      batch.map(async (repo) => {
        const scan = await scanRepository(settings, repo.slug, repo.mainBranch, deepScan)
        return {
          slug: repo.slug,
          fullName: repo.fullName,
          branch: repo.mainBranch,
          codeContext: scan.codeContext ?? "",
          contextFilesRead: scan.contextFilesRead ?? [],
          readmeContent: scan.readmeContent,
        }
      })
    )
    for (const r of batchResults) {
      if (r.status === "fulfilled") results.push(r.value)
    }
  }

  // Build a combined code context labelled by repo
  const combinedCodeContext = results
    .filter((r) => r.codeContext)
    .map((r) => `=== REPOSITORY: ${r.fullName} (branch: ${r.branch}) ===\n\n${r.codeContext}`)
    .join("\n\n")

  const allContextFiles = results.flatMap((r) =>
    r.contextFilesRead.map((f) => `${r.slug}/${f}`)
  )

  return { repos: results, combinedCodeContext, allContextFiles }
}

// ─── File parsers ─────────────────────────────────────────────────────────────

/** Known npm package → tech stack label mappings */
const NPM_TECH_MAP: Record<string, string> = {
  react: "React", "react-dom": "React", next: "Next.js", nuxt: "Nuxt.js",
  vue: "Vue.js", angular: "Angular", svelte: "Svelte",
  express: "Express.js", fastify: "Fastify", koa: "Koa", hapi: "@hapi/hapi",
  nestjs: "NestJS", "@nestjs/core": "NestJS",
  graphql: "GraphQL", "@apollo/server": "Apollo GraphQL", "apollo-server": "Apollo GraphQL",
  prisma: "Prisma", "@prisma/client": "Prisma",
  typeorm: "TypeORM", sequelize: "Sequelize", mongoose: "Mongoose",
  pg: "PostgreSQL", mysql2: "MySQL", "better-sqlite3": "SQLite",
  redis: "Redis", ioredis: "Redis",
  kafka: "Kafka", "kafkajs": "Kafka",
  amqplib: "RabbitMQ", "amqp-connection-manager": "RabbitMQ",
  stripe: "Stripe", "@stripe/stripe-js": "Stripe",
  "aws-sdk": "AWS SDK", "@aws-sdk/client-s3": "AWS S3", "@aws-sdk/client-sqs": "AWS SQS",
  "firebase-admin": "Firebase", "@google-cloud/storage": "Google Cloud Storage",
  axios: "Axios", "node-fetch": "Node.js", typescript: "TypeScript",
  jest: "Jest", vitest: "Vitest", playwright: "Playwright",
  tailwindcss: "Tailwind CSS", "@mui/material": "Material UI",
  passport: "Passport.js", "passport-jwt": "Passport.js",
  jsonwebtoken: "JWT", "express-jwt": "JWT",
  "next-auth": "NextAuth.js",
  zod: "Zod", "class-validator": "class-validator",
  "socket.io": "Socket.io", ws: "WebSocket",
  "bull": "Bull (Redis Queue)", "bullmq": "BullMQ",
}

/** Known Python package → tech stack label mappings */
const PY_TECH_MAP: Record<string, string> = {
  django: "Django", flask: "Flask", fastapi: "FastAPI", tornado: "Tornado",
  sqlalchemy: "SQLAlchemy", alembic: "Alembic",
  psycopg2: "PostgreSQL", "psycopg2-binary": "PostgreSQL",
  pymongo: "MongoDB", redis: "Redis", celery: "Celery",
  boto3: "AWS SDK", botocore: "AWS SDK",
  stripe: "Stripe", requests: "Python Requests",
  pydantic: "Pydantic", uvicorn: "Uvicorn", gunicorn: "Gunicorn",
  pytest: "Pytest", numpy: "NumPy", pandas: "Pandas",
  "python-jose": "JWT", "PyJWT": "JWT", authlib: "OAuth/OIDC",
  kafka: "Kafka", "confluent-kafka": "Kafka",
}

function parsePackageJson(content: string): { techStack: string[]; externalDeps: string[]; authMechanisms: string[] } {
  const techStack: string[] = []
  const externalDeps: string[] = []
  const authMechanisms: string[] = []
  try {
    const pkg = JSON.parse(content)
    const allDeps = {
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    }
    for (const dep of Object.keys(allDeps)) {
      const mapped = NPM_TECH_MAP[dep]
      if (mapped && !techStack.includes(mapped)) techStack.push(mapped)
    }
    // Detect external SaaS deps
    if (allDeps.stripe || allDeps["@stripe/stripe-js"]) externalDeps.push("Stripe (payments)")
    if (allDeps["@sendgrid/mail"] || allDeps.nodemailer) externalDeps.push("SendGrid / Email provider")
    if (allDeps.twilio) externalDeps.push("Twilio (SMS/Voice)")
    if (allDeps["@aws-sdk/client-ses"]) externalDeps.push("AWS SES (Email)")
    if (allDeps["firebase-admin"] || allDeps.firebase) externalDeps.push("Firebase")
    if (allDeps.datadog || allDeps["dd-trace"]) externalDeps.push("Datadog")
    if (allDeps["@sentry/node"] || allDeps["@sentry/browser"]) externalDeps.push("Sentry (error tracking)")
    if (allDeps.auth0 || allDeps["@auth0/nextjs-auth0"]) { externalDeps.push("Auth0"); authMechanisms.push("Auth0 OAuth 2.0") }
    if (allDeps["next-auth"] || allDeps["@auth/core"]) authMechanisms.push("NextAuth.js (OAuth)")
    if (allDeps.jsonwebtoken || allDeps["express-jwt"] || allDeps["passport-jwt"]) authMechanisms.push("JWT")
    if (allDeps.passport) authMechanisms.push("Passport.js")
    // Add Node.js as base if express/fastify/etc present
    if (allDeps.express || allDeps.fastify || allDeps.koa) techStack.unshift("Node.js")
    if (pkg.name) {/* no-op — used for service detection in caller */}
  } catch { /* ignore parse errors */ }
  return { techStack, externalDeps, authMechanisms }
}

function parseRequirementsTxt(content: string): { techStack: string[]; externalDeps: string[]; authMechanisms: string[] } {
  const techStack = ["Python"]
  const externalDeps: string[] = []
  const authMechanisms: string[] = []
  const lines = content.split("\n").map(l => l.trim().toLowerCase().split(/[>=<!;\s]/)[0]).filter(Boolean)
  for (const pkg of lines) {
    const mapped = PY_TECH_MAP[pkg] ?? PY_TECH_MAP[pkg.replace("-", "_")]
    if (mapped && !techStack.includes(mapped)) techStack.push(mapped)
  }
  if (lines.some(l => l.includes("stripe"))) { externalDeps.push("Stripe (payments)") }
  if (lines.some(l => l.includes("boto3") || l.includes("botocore"))) { externalDeps.push("AWS SDK") }
  if (lines.some(l => l.includes("twilio"))) { externalDeps.push("Twilio (SMS/Voice)") }
  if (lines.some(l => l.includes("pyjwt") || l.includes("python-jose"))) { authMechanisms.push("JWT") }
  if (lines.some(l => l.includes("authlib"))) { authMechanisms.push("OAuth 2.0 / OIDC") }
  if (lines.some(l => l.includes("django-allauth"))) { authMechanisms.push("Django AllAuth (OAuth)") }
  return { techStack, externalDeps, authMechanisms }
}

function parseDockerCompose(content: string, jsYaml: { load: (s: string) => unknown }): {
  services: ServiceNode[]
  connections: ServiceConnection[]
  techStack: string[]
} {
  const services: ServiceNode[] = []
  const connections: ServiceConnection[] = []
  const techStack: string[] = []

  try {
    const parsed = jsYaml.load(content) as Record<string, unknown>
    if (!parsed?.services || typeof parsed.services !== "object") return { services, connections, techStack }
    const dcServices = parsed.services as Record<string, Record<string, unknown>>

    for (const [svcName, svcDef] of Object.entries(dcServices)) {
      if (!svcDef || typeof svcDef !== "object") continue
      const image = (svcDef.image as string | undefined) ?? ""
      const build = svcDef.build
      const ports = (svcDef.ports as Array<string | number> | undefined) ?? []
      const environment = svcDef.environment
      const imgLower = image.toLowerCase()
      const isInternetFacing = ports.length > 0

      // Detect service type from image
      let type = "Other"
      let auth = "None"
      if (imgLower.includes("postgres") || imgLower.includes("postgis")) { type = "Database"; techStack.push("PostgreSQL") }
      else if (imgLower.includes("mysql") || imgLower.includes("mariadb")) { type = "Database"; techStack.push("MySQL") }
      else if (imgLower.includes("mongo")) { type = "Database"; techStack.push("MongoDB") }
      else if (imgLower.includes("redis")) { type = "Cache"; techStack.push("Redis") }
      else if (imgLower.includes("rabbitmq")) { type = "Message Queue"; techStack.push("RabbitMQ") }
      else if (imgLower.includes("kafka") || imgLower.includes("zookeeper")) { type = "Message Queue"; techStack.push("Kafka") }
      else if (imgLower.includes("nginx")) { type = "Load Balancer"; techStack.push("Nginx") }
      else if (imgLower.includes("traefik")) { type = "Load Balancer"; techStack.push("Traefik") }
      else if (imgLower.includes("elasticsearch")) { type = "Database"; techStack.push("Elasticsearch") }
      else if (imgLower.includes("minio")) { type = "File Storage"; techStack.push("MinIO") }
      else if (imgLower.includes("keycloak")) { type = "Identity Provider"; auth = "OAuth 2.0"; techStack.push("Keycloak") }
      else if (imgLower.includes("vault")) { type = "Other"; techStack.push("HashiCorp Vault") }
      else if (build || !image) { type = isInternetFacing ? "REST API" : "Background Worker" }
      else if (isInternetFacing) { type = "REST API" }
      else { type = "Background Worker" }

      // Detect env-based auth hints
      const envObj = Array.isArray(environment)
        ? Object.fromEntries(environment.map((e: unknown) => typeof e === "string" ? e.split("=") : ["", ""]))
        : (environment as Record<string, string> ?? {})
      const envKeys = Object.keys(envObj).map(k => k.toUpperCase())
      if (envKeys.some(k => k.includes("JWT"))) auth = "JWT"
      if (envKeys.some(k => k.includes("OAUTH") || k.includes("OIDC"))) auth = "OAuth 2.0"
      if (envKeys.some(k => k.includes("API_KEY"))) auth = "API Key"

      if (image && !image.startsWith("./")) techStack.push(image.split(":")[0].split("/").pop() ?? image)

      services.push({
        name: svcName,
        type,
        internetFacing: isInternetFacing,
        auth,
        description: image ? `Image: ${image}` : "Custom build",
      })
    }

    // Infer connections from depends_on
    for (const [svcName, svcDef] of Object.entries(dcServices)) {
      if (!svcDef || typeof svcDef !== "object") continue
      const deps = svcDef.depends_on
      if (!deps) continue
      const depNames: string[] = Array.isArray(deps) ? deps : Object.keys(deps as object)
      for (const dep of depNames) {
        const targetSvc = services.find(s => s.name === dep)
        const proto = targetSvc?.type === "Database" ? "SQL/TLS"
          : targetSvc?.type === "Cache" ? "Redis"
          : targetSvc?.type === "Message Queue" ? "AMQP"
          : "HTTPS"
        connections.push({
          from: svcName,
          to: dep,
          protocol: proto,
          dataTransferred: targetSvc?.type === "Database" ? "Application data" : targetSvc?.type === "Cache" ? "Session / cache data" : "Messages",
          encrypted: proto !== "Redis" && proto !== "AMQP",
        })
      }
    }
  } catch { /* silent */ }

  return { services, connections, techStack: [...new Set(techStack)] }
}

function parseTerraform(content: string): {
  techStack: string[]
  hosting: string
  region: string
  services: ServiceNode[]
} {
  const techStack: string[] = []
  const services: ServiceNode[] = []
  let hosting = ""
  let region = ""

  // Detect provider
  if (/provider\s+"aws"/i.test(content)) { hosting = "AWS"; techStack.push("Terraform (AWS)") }
  if (/provider\s+"google"/i.test(content)) { hosting = "GCP"; techStack.push("Terraform (GCP)") }
  if (/provider\s+"azurerm"/i.test(content)) { hosting = "Azure"; techStack.push("Terraform (Azure)") }

  // Extract region
  const regionMatch = content.match(/region\s*=\s*"([^"]+)"/)
  if (regionMatch) region = regionMatch[1]

  // Detect resource types
  const resourceMatches = [...content.matchAll(/resource\s+"([^"]+)"\s+"([^"]+)"/g)]
  const seen = new Set<string>()
  for (const [, resourceType, resourceName] of resourceMatches) {
    const rt = resourceType.toLowerCase()
    // ECS / EKS / Lambda / GKE / Cloud Run / AKS
    if ((rt.includes("ecs") || rt.includes("ecs_task") || rt.includes("ecs_service")) && !seen.has("ECS")) {
      seen.add("ECS"); techStack.push("AWS ECS"); services.push({ name: resourceName, type: "REST API", internetFacing: false, auth: "None", description: "ECS service (Terraform)" })
    }
    if (rt.includes("eks") && !seen.has("EKS")) { seen.add("EKS"); techStack.push("AWS EKS (Kubernetes)") }
    if (rt.includes("lambda") && !seen.has("Lambda")) { seen.add("Lambda"); techStack.push("AWS Lambda") }
    if (rt.includes("rds") && !seen.has("RDS")) { seen.add("RDS"); techStack.push("AWS RDS"); services.push({ name: resourceName, type: "Database", internetFacing: false, auth: "None", description: "RDS database (Terraform)" }) }
    if (rt.includes("s3") && !seen.has("S3")) { seen.add("S3"); techStack.push("AWS S3"); services.push({ name: resourceName, type: "File Storage", internetFacing: false, auth: "None", description: "S3 bucket (Terraform)" }) }
    if (rt.includes("elasticache") && !seen.has("ElastiCache")) { seen.add("ElastiCache"); techStack.push("AWS ElastiCache (Redis)") }
    if (rt.includes("alb") || rt.includes("lb") && !seen.has("ALB")) { seen.add("ALB"); techStack.push("AWS ALB") }
    if (rt.includes("api_gateway") && !seen.has("APIGateway")) { seen.add("APIGateway"); techStack.push("AWS API Gateway"); services.push({ name: resourceName, type: "API Gateway", internetFacing: true, auth: "API Key", description: "API Gateway (Terraform)" }) }
    if (rt.includes("google_container_cluster") && !seen.has("GKE")) { seen.add("GKE"); techStack.push("Google Kubernetes Engine") }
    if (rt.includes("google_cloud_run") && !seen.has("CloudRun")) { seen.add("CloudRun"); techStack.push("Google Cloud Run") }
    if (rt.includes("google_sql") && !seen.has("CloudSQL")) { seen.add("CloudSQL"); techStack.push("Google Cloud SQL") }
    if (rt.includes("azurerm_kubernetes") && !seen.has("AKS")) { seen.add("AKS"); techStack.push("Azure Kubernetes Service") }
    if (rt.includes("azurerm_function") && !seen.has("AzureFunc")) { seen.add("AzureFunc"); techStack.push("Azure Functions") }
    if (rt.includes("azurerm_sql") || rt.includes("azurerm_mssql") && !seen.has("AzureSQL")) { seen.add("AzureSQL"); techStack.push("Azure SQL Database") }
  }

  return { techStack: [...new Set(techStack)], hosting, region, services }
}

function parseDotEnvExample(content: string): {
  authMechanisms: string[]
  externalDeps: string[]
  techStack: string[]
  dataClassification: string[]
} {
  const authMechanisms: string[] = []
  const externalDeps: string[] = []
  const techStack: string[] = []
  const dataClassification: string[] = []

  const keys = content
    .split("\n")
    .map(l => l.trim())
    .filter(l => l && !l.startsWith("#"))
    .map(l => l.split("=")[0].trim().toUpperCase())

  // Auth mechanisms
  if (keys.some(k => k.includes("JWT"))) authMechanisms.push("JWT")
  if (keys.some(k => k.includes("OAUTH") || k.includes("OAUTH2"))) authMechanisms.push("OAuth 2.0")
  if (keys.some(k => k.includes("OIDC"))) authMechanisms.push("OIDC")
  if (keys.some(k => k.includes("SAML"))) authMechanisms.push("SAML")
  if (keys.some(k => k.includes("API_KEY") || k.includes("API_SECRET"))) authMechanisms.push("API Key")
  if (keys.some(k => k.includes("SESSION_SECRET") || k.includes("SESSION_KEY"))) authMechanisms.push("Session Cookie")
  if (keys.some(k => k.includes("BASIC_AUTH"))) authMechanisms.push("Basic Auth")
  if (keys.some(k => k.includes("MFA") || k.includes("TOTP") || k.includes("OTP"))) authMechanisms.push("MFA / TOTP")

  // External deps from env key patterns
  if (keys.some(k => k.startsWith("STRIPE"))) externalDeps.push("Stripe (payments)")
  if (keys.some(k => k.startsWith("SENDGRID") || k.startsWith("MAILGUN") || k.startsWith("POSTMARK"))) externalDeps.push("Email provider (SendGrid/Mailgun)")
  if (keys.some(k => k.startsWith("TWILIO"))) externalDeps.push("Twilio (SMS/Voice)")
  if (keys.some(k => k.startsWith("AWS_"))) externalDeps.push("AWS")
  if (keys.some(k => k.startsWith("GCP_") || k.startsWith("GOOGLE_"))) externalDeps.push("Google Cloud")
  if (keys.some(k => k.startsWith("AZURE_"))) externalDeps.push("Microsoft Azure")
  if (keys.some(k => k.startsWith("SENTRY"))) externalDeps.push("Sentry (error tracking)")
  if (keys.some(k => k.startsWith("DATADOG") || k === "DD_API_KEY")) externalDeps.push("Datadog")
  if (keys.some(k => k.startsWith("MIXPANEL") || k.startsWith("SEGMENT") || k.startsWith("AMPLITUDE"))) externalDeps.push("Analytics provider")
  if (keys.some(k => k.startsWith("SLACK_"))) externalDeps.push("Slack")
  if (keys.some(k => k.startsWith("GITHUB_"))) externalDeps.push("GitHub API")
  if (keys.some(k => k.startsWith("AUTH0_"))) { externalDeps.push("Auth0"); authMechanisms.push("Auth0 OAuth 2.0") }
  if (keys.some(k => k.startsWith("OKTA_"))) { externalDeps.push("Okta"); authMechanisms.push("Okta SAML/OIDC") }
  if (keys.some(k => k.startsWith("FIREBASE_"))) externalDeps.push("Firebase")
  if (keys.some(k => k.startsWith("CLOUDINARY_"))) externalDeps.push("Cloudinary (media)")
  if (keys.some(k => k.startsWith("INTERCOM_"))) externalDeps.push("Intercom")
  if (keys.some(k => k.startsWith("HUBSPOT_") || k.startsWith("SALESFORCE_"))) externalDeps.push("CRM (HubSpot/Salesforce)")

  // Tech stack hints
  if (keys.some(k => k.startsWith("DATABASE_URL") || k.startsWith("POSTGRES") || k.startsWith("PG_"))) techStack.push("PostgreSQL")
  if (keys.some(k => k.startsWith("MONGO") || k.includes("MONGODB"))) techStack.push("MongoDB")
  if (keys.some(k => k.startsWith("REDIS"))) techStack.push("Redis")
  if (keys.some(k => k.startsWith("RABBITMQ") || k.startsWith("AMQP"))) techStack.push("RabbitMQ")
  if (keys.some(k => k.startsWith("KAFKA"))) techStack.push("Kafka")
  if (keys.some(k => k.startsWith("ELASTICSEARCH"))) techStack.push("Elasticsearch")
  if (keys.some(k => k.startsWith("S3_") || k === "AWS_BUCKET_NAME")) techStack.push("AWS S3")

  // Data classification hints from key names
  if (keys.some(k => k.includes("PAYMENT") || k.includes("STRIPE") || k.includes("BILLING"))) dataClassification.push("Financial")
  if (keys.some(k => k.includes("PII") || k.includes("PERSONAL") || k.includes("EMAIL_FIELD"))) dataClassification.push("PII")
  if (keys.some(k => k.includes("HEALTH") || k.includes("PHI") || k.includes("MEDICAL"))) dataClassification.push("PHI")
  if (keys.some(k => k.includes("SECRET") || k.includes("PRIVATE_KEY") || k.includes("CREDENTIAL"))) dataClassification.push("Credentials")

  return { authMechanisms, externalDeps, techStack, dataClassification }
}

function parseDockerfile(content: string): { techStack: string[]; services: ServiceNode[] } {
  const techStack: string[] = []
  const services: ServiceNode[] = []

  const fromMatches = [...content.matchAll(/^FROM\s+([^\s]+)/gim)]
  for (const [, image] of fromMatches) {
    const imgLower = image.toLowerCase().split(":")[0]
    if (imgLower === "node" || imgLower.includes("node")) techStack.push("Node.js")
    if (imgLower === "python" || imgLower.includes("python")) techStack.push("Python")
    if (imgLower === "golang" || imgLower === "go") techStack.push("Go")
    if (imgLower === "openjdk" || imgLower.includes("java") || imgLower.includes("eclipse-temurin")) techStack.push("Java")
    if (imgLower.includes("ruby")) techStack.push("Ruby")
    if (imgLower.includes("php")) techStack.push("PHP")
    if (imgLower.includes("rust")) techStack.push("Rust")
    if (imgLower.includes("dotnet") || imgLower.includes("aspnet")) techStack.push(".NET")
    if (imgLower.includes("nginx")) techStack.push("Nginx")
    if (imgLower.includes("alpine")) {/* just a base */ }
  }

  // Detect exposed ports
  const exposeMatch = content.match(/^EXPOSE\s+(\d+)/im)
  if (exposeMatch) {
    const port = parseInt(exposeMatch[1])
    services.push({
      name: "Application",
      type: port === 80 || port === 443 || port === 3000 || port === 8080 ? "REST API" : "Background Worker",
      internetFacing: port === 80 || port === 443 || port === 3000 || port === 8080,
      auth: "None",
      description: `Dockerfile — exposes port ${port}`,
    })
  }

  return { techStack: [...new Set(techStack)], services }
}

function parseGoMod(content: string): { techStack: string[] } {
  const techStack = ["Go"]
  if (content.includes("gin-gonic")) techStack.push("Gin (Go)")
  if (content.includes("echo")) techStack.push("Echo (Go)")
  if (content.includes("fiber")) techStack.push("Fiber (Go)")
  if (content.includes("gorm")) techStack.push("GORM")
  if (content.includes("lib/pq") || content.includes("pgx")) techStack.push("PostgreSQL")
  if (content.includes("go-redis")) techStack.push("Redis")
  if (content.includes("aws-sdk-go")) techStack.push("AWS SDK")
  return { techStack }
}

// ─── Main scanner ─────────────────────────────────────────────────────────────

// ─── Deep scan helper ─────────────────────────────────────────────────────────

/**
 * deepScanRepository reads route/controller files, auth middleware, DB models,
 * and config files to build a richer threat-modelling context string.
 *
 * This is NOT SAST — we are not detecting vulnerabilities. We are reading
 * file content to give the AI a better picture of:
 *   - what API endpoints exist and which are authenticated vs public
 *   - what auth patterns are enforced in middleware
 *   - what sensitive data models exist
 *   - deployment config context (CORS, TLS, feature flags)
 */
async function deepScanRepository(
  reader: RepoReader,
  rootEntries: Array<{ path: string; type: "commit_file" | "commit_directory" }>
): Promise<{ codeContext: string; contextFilesRead: string[] }> {
  const contextFilesRead: string[] = []
  const sections: string[] = []

  const rootDirs = rootEntries.filter(e => e.type === "commit_directory").map(e => e.path.split("/").pop() ?? "")
  const rootFiles = rootEntries.filter(e => e.type === "commit_file").map(e => e.path.split("/").pop() ?? "")

  // ── README ──
  for (const name of ["README.md", "readme.md", "README.rst", "README.txt", "README"]) {
    if (rootFiles.includes(name)) {
      const content = await reader.readFile(name)
      if (content) {
        contextFilesRead.push(name)
        sections.push(`### README\n${content.slice(0, 3000)}`)
        break
      }
    }
  }

  // ── Route / controller files ──
  // Candidates: routes/, controllers/, src/routes/, src/controllers/,
  //             app/routes/, app/controllers/, views.py, *.router.ts (root)
  const routeDirCandidates = ["routes", "controllers", "router", "routers", "api", "views", "handlers"]
  for (const dir of routeDirCandidates) {
    // check top-level and src/ prefix
    for (const prefix of ["", "src/", "app/", "backend/", "server/"]) {
      const dirPath = `${prefix}${dir}`
      if (rootDirs.includes(dir) || prefix) {
        const entries = await reader.listDir(dirPath)
        if (entries.length === 0) continue
        // Read up to 5 route files
        const routeFiles = entries
          .filter(e => e.type === "commit_file" && (
            e.path.endsWith(".ts") || e.path.endsWith(".js") || e.path.endsWith(".py") ||
            e.path.endsWith(".go") || e.path.endsWith(".rb") || e.path.endsWith(".java")
          ))
          .slice(0, 5)
        for (const f of routeFiles) {
          const content = await reader.readFile(f.path)
          if (content) {
            contextFilesRead.push(f.path)
            // Extract just route/endpoint definitions — truncate to avoid overwhelming the prompt
            sections.push(`### Route file: ${f.path}\n${content.slice(0, 2000)}`)
          }
        }
        if (routeFiles.length > 0) break // found real entries — don't keep searching sub-prefixes
      }
    }
  }

  // Root-level router files (e.g. index.router.ts, app.routes.ts)
  const rootRouterFiles = rootEntries
    .filter(e => e.type === "commit_file" && (
      e.path.includes("router") || e.path.includes("routes") || e.path === "app.ts" || e.path === "server.ts" || e.path === "main.py"
    ))
    .slice(0, 3)
  for (const f of rootRouterFiles) {
    if (contextFilesRead.includes(f.path)) continue
    const content = await reader.readFile(f.path)
    if (content) {
      contextFilesRead.push(f.path)
      sections.push(`### Router/entry: ${f.path}\n${content.slice(0, 2000)}`)
    }
  }

  // ── Auth middleware ──
  const authDirCandidates = ["middleware", "middlewares", "auth", "authentication", "authorization"]
  for (const dir of authDirCandidates) {
    for (const prefix of ["", "src/", "app/", "backend/"]) {
      const dirPath = `${prefix}${dir}`
      const entries = await reader.listDir(dirPath)
      if (entries.length === 0) continue
      const authFiles = entries
        .filter(e => e.type === "commit_file" && (
          e.path.endsWith(".ts") || e.path.endsWith(".js") || e.path.endsWith(".py") ||
          e.path.endsWith(".go") || e.path.endsWith(".rb")
        ))
        .slice(0, 3)
      for (const f of authFiles) {
        if (contextFilesRead.includes(f.path)) continue
        const content = await reader.readFile(f.path)
        if (content) {
          contextFilesRead.push(f.path)
          sections.push(`### Auth middleware: ${f.path}\n${content.slice(0, 2000)}`)
        }
      }
      if (authFiles.length > 0) break
    }
  }

  // ── DB model / schema files ──
  const modelDirCandidates = ["models", "model", "entities", "entity", "schema", "schemas", "db", "database", "prisma"]
  for (const dir of modelDirCandidates) {
    for (const prefix of ["", "src/", "app/", "backend/"]) {
      const dirPath = `${prefix}${dir}`
      const entries = await reader.listDir(dirPath)
      if (entries.length === 0) continue
      const modelFiles = entries
        .filter(e => e.type === "commit_file" && (
          e.path.endsWith(".ts") || e.path.endsWith(".js") || e.path.endsWith(".py") ||
          e.path.endsWith(".go") || e.path.endsWith(".prisma") || e.path.endsWith(".sql") ||
          e.path.endsWith(".rb") || e.path.endsWith(".java")
        ))
        .slice(0, 4)
      for (const f of modelFiles) {
        if (contextFilesRead.includes(f.path)) continue
        const content = await reader.readFile(f.path)
        if (content) {
          contextFilesRead.push(f.path)
          sections.push(`### Data model: ${f.path}\n${content.slice(0, 2000)}`)
        }
      }
      if (modelFiles.length > 0) break
    }
  }

  // ── Config files ──
  const configFiles = [
    "config.yaml", "config.yml", "config.json", "application.properties",
    "application.yml", "application.yaml", "settings.py", "config/config.yaml",
    "src/config.ts", "src/config.js",
  ]
  for (const cfgPath of configFiles) {
    if (contextFilesRead.includes(cfgPath)) continue
    const content = await reader.readFile(cfgPath)
    if (content) {
      contextFilesRead.push(cfgPath)
      sections.push(`### Config: ${cfgPath}\n${content.slice(0, 1500)}`)
      break // one config file is enough
    }
  }

  const codeContext = sections.length > 0
    ? sections.join("\n\n")
    : ""

  return { codeContext, contextFilesRead }
}

export async function scanRepository(
  settings: BitbucketSettings,
  repoSlug: string,
  branch: string,
  deepScan = false
): Promise<ScanResult> {
  return scanRepositoryWith(bitbucketReader(settings, repoSlug, branch), deepScan)
}

/**
 * Provider-neutral repository scan. Bitbucket, GitHub and GitLab all supply a
 * RepoReader; the parsing below doesn't know which one it is talking to.
 */
export async function scanRepositoryWith(reader: RepoReader, deepScan = false): Promise<ScanResult> {
  // Dynamically import js-yaml for YAML parsing
  let jsYaml: { load: (s: string) => unknown }
  try {
    jsYaml = await import("js-yaml")
  } catch {
    jsYaml = {
      load: (s: string) => {
        // Minimal fallback: try JSON
        try { return JSON.parse(s) } catch { return null }
      },
    }
  }

  const allServices: ServiceNode[] = []
  const allConnections: ServiceConnection[] = []
  const allTechStack: string[] = []
  const allExternalDeps: string[] = []
  const allAuthMechanisms: string[] = []
  const allDataClassification: string[] = []
  const filesScanned: string[] = []
  let hosting = ""
  let region = ""

  // Helper to merge arrays deduped
  const merge = (target: string[], source: string[]) => {
    for (const s of source) {
      if (s && !target.includes(s)) target.push(s)
    }
  }

  // ── 1. Root directory listing ──
  const rootEntries = await reader.listDir("")
  const rootFiles = rootEntries.filter(e => e.type === "commit_file").map(e => e.path.split("/").pop() ?? "")
  const rootDirs = rootEntries.filter(e => e.type === "commit_directory").map(e => e.path.split("/").pop() ?? "")

  // Monorepo service dirs to probe
  const serviceSubdirs: string[] = []
  for (const dir of ["apps", "services", "packages", "microservices", "backend", "frontend", "api"]) {
    if (rootDirs.includes(dir)) {
      const subEntries = await reader.listDir(dir)
      for (const sub of subEntries.filter(e => e.type === "commit_directory")) {
        serviceSubdirs.push(sub.path) // e.g. "apps/api"
      }
    }
  }

  // Paths to scan: root + monorepo subdirs
  const scanPaths = ["", ...serviceSubdirs]

  for (const basePath of scanPaths) {
    const prefix = basePath ? `${basePath}/` : ""

    // ── package.json ──
    const pkgJson = await reader.readFile(`${prefix}package.json`)
    if (pkgJson) {
      filesScanned.push(`${prefix}package.json`)
      const r = parsePackageJson(pkgJson)
      merge(allTechStack, r.techStack)
      merge(allExternalDeps, r.externalDeps)
      merge(allAuthMechanisms, r.authMechanisms)
      // If in a subdir, create a named service
      if (basePath) {
        try {
          const pkgName = (JSON.parse(pkgJson).name as string | undefined) ?? basePath.split("/").pop() ?? basePath
          const hasExpress = pkgJson.includes('"express"') || pkgJson.includes('"fastify"') || pkgJson.includes('"next"')
          const hasReact = pkgJson.includes('"react"') || pkgJson.includes('"next"')
          allServices.push({
            name: pkgName,
            type: hasReact ? "Frontend" : hasExpress ? "REST API" : "Background Worker",
            internetFacing: hasReact || hasExpress,
            auth: "None",
            description: `Detected from ${prefix}package.json`,
          })
        } catch { /* ignore */ }
      }
    }

    // ── requirements.txt ──
    const reqs = await reader.readFile(`${prefix}requirements.txt`)
    if (reqs) {
      filesScanned.push(`${prefix}requirements.txt`)
      const r = parseRequirementsTxt(reqs)
      merge(allTechStack, r.techStack)
      merge(allExternalDeps, r.externalDeps)
      merge(allAuthMechanisms, r.authMechanisms)
    }

    // ── pyproject.toml ──
    const pyproject = await reader.readFile(`${prefix}pyproject.toml`)
    if (pyproject) {
      filesScanned.push(`${prefix}pyproject.toml`)
      if (!allTechStack.includes("Python")) allTechStack.push("Python")
      // Extract deps from [tool.poetry.dependencies] section
      const depsSection = pyproject.match(/\[tool\.poetry\.dependencies\]([\s\S]*?)(?=\[|$)/)?.[1] ?? ""
      const fakeReqs = depsSection.split("\n").map(l => l.split("=")[0].trim()).filter(Boolean).join("\n")
      const r = parseRequirementsTxt(fakeReqs)
      merge(allTechStack, r.techStack)
    }

    // ── go.mod ──
    const goMod = await reader.readFile(`${prefix}go.mod`)
    if (goMod) {
      filesScanned.push(`${prefix}go.mod`)
      const r = parseGoMod(goMod)
      merge(allTechStack, r.techStack)
    }

    // ── Dockerfile ──
    for (const dfName of ["Dockerfile", "dockerfile", `Dockerfile.${basePath.split("/").pop()}`]) {
      const dockerfile = await reader.readFile(`${prefix}${dfName}`)
      if (dockerfile) {
        filesScanned.push(`${prefix}${dfName}`)
        const r = parseDockerfile(dockerfile)
        merge(allTechStack, r.techStack)
        for (const svc of r.services) {
          if (basePath) svc.name = basePath.split("/").pop() ?? svc.name
          allServices.push(svc)
        }
        break
      }
    }

    // ── docker-compose.yml ──
    for (const dcName of ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"]) {
      const dc = await reader.readFile(`${prefix}${dcName}`)
      if (dc) {
        filesScanned.push(`${prefix}${dcName}`)
        const r = parseDockerCompose(dc, jsYaml as { load: (s: string) => unknown })
        allServices.push(...r.services)
        allConnections.push(...r.connections)
        merge(allTechStack, r.techStack)
        break
      }
    }

    // ── .env.example ──
    for (const envName of [".env.example", ".env.sample", ".env.template", ".env.dist"]) {
      const envEx = await reader.readFile(`${prefix}${envName}`)
      if (envEx) {
        filesScanned.push(`${prefix}${envName}`)
        const r = parseDotEnvExample(envEx)
        merge(allAuthMechanisms, r.authMechanisms)
        merge(allExternalDeps, r.externalDeps)
        merge(allTechStack, r.techStack)
        merge(allDataClassification, r.dataClassification)
        break
      }
    }
  }

  // ── Terraform files (root only — glob *.tf) ──
  const tfEntries = rootEntries.filter(e => e.type === "commit_file" && e.path.endsWith(".tf"))
  for (const tf of tfEntries.slice(0, 5)) {
    const content = await reader.readFile(tf.path)
    if (content) {
      filesScanned.push(tf.path)
      const r = parseTerraform(content)
      merge(allTechStack, r.techStack)
      if (r.hosting && !hosting) hosting = r.hosting
      if (r.region && !region) region = r.region
      allServices.push(...r.services)
    }
  }

  // ── Infer hosting from tech stack if not from Terraform ──
  if (!hosting) {
    if (allTechStack.some(t => t.includes("AWS"))) hosting = "AWS"
    else if (allTechStack.some(t => t.includes("GCP") || t.includes("Google Cloud"))) hosting = "GCP"
    else if (allTechStack.some(t => t.includes("Azure"))) hosting = "Azure"
  }

  // ── Deduplicate services by name ──
  const seenNames = new Set<string>()
  const uniqueServices = allServices.filter(s => {
    if (seenNames.has(s.name)) return false
    seenNames.add(s.name)
    return true
  })

  // ── Deep scan (opt-in) — read route/auth/model/config files for context ──
  let readmeContent: string | undefined
  let codeContext: string | undefined
  let contextFilesRead: string[] | undefined
  if (deepScan) {
    const ds = await deepScanRepository(reader, rootEntries)
    codeContext = ds.codeContext || undefined
    contextFilesRead = ds.contextFilesRead.length > 0 ? ds.contextFilesRead : undefined
    // Extract README separately for auto-filling system description
    if (contextFilesRead?.some(f => f.toLowerCase().startsWith("readme"))) {
      const rmSection = ds.codeContext.split("\n\n").find(s => s.startsWith("### README"))
      readmeContent = rmSection?.replace(/^### README\n/, "").trim()
    }
  }

  return {
    services: uniqueServices,
    connections: allConnections,
    techStack: [...new Set(allTechStack)].filter(Boolean),
    externalDeps: [...new Set(allExternalDeps)].filter(Boolean),
    authMechanisms: [...new Set(allAuthMechanisms)].filter(Boolean),
    dataClassification: [...new Set(allDataClassification)].filter(Boolean),
    deploymentModel: {
      environment: "Production",
      hosting: hosting || "Other",
      region: region,
    },
    filesScanned,
    repoUrl: reader.repoUrl,
    readmeContent,
    codeContext,
    contextFilesRead,
  }
}

// ─── Project-level comprehensive scan ─────────────────────────────────────────
// Used for multi-repo diagram generation (HLD + DFD + LLD diagram sets).
// Replaces the old scanMultipleRepos() for project-mode diagram generation.

export type ServiceInventory = {
  slug: string
  fullName: string
  description: string
  mainBranch: string
  techStack: string[]
  isInternetFacing: boolean
  exposedPorts: number[]
  authMechanisms: string[]
  dataClassification: string[]
  outboundDeps: Array<{
    envKey: string      // e.g. "AUTH_SERVICE_URL"
    rawValue: string    // e.g. "http://auth-service:3000"
    hostname: string    // parsed: "auth-service"
    isExternal: boolean // true if stripe.com, amazonaws.com, etc.
  }>
  dataStores: string[]          // ["PostgreSQL", "Redis"]
  externalIntegrations: string[] // ["Stripe", "AWS S3"]
  scanStatus: "ok" | "timeout" | "no_files"
}

export type ServiceEdge = {
  from: string      // source slug
  to: string        // target slug or external name
  dataType: string  // "auth token", "financial data", etc.
  envKey: string    // env var that revealed this connection
  isExternal: boolean
  encrypted: boolean
}

export type ServiceDomain = {
  name: string        // safe identifier e.g. "auth_domain"
  displayName: string // "Auth Domain"
  services: ServiceInventory[]
}

export type ProjectScanResult = {
  services: ServiceInventory[]
  edges: ServiceEdge[]
  domains: ServiceDomain[]
  deepScannedRepos: Array<{
    slug: string
    fullName: string
    codeContext: string
    contextFilesRead: string[]
  }>
  totalRepos: number
  successCount: number
  timeoutCount: number
}

// ─── Hostname extraction helpers ──────────────────────────────────────────────

function extractHostnameFromValue(value: string): string {
  if (!value || value.startsWith("$") || value.startsWith("{") || value === "true" || value === "false") return ""
  const cleaned = value.replace(/^["']|["']$/g, "").trim()
  try {
    if (cleaned.includes("://")) {
      const url = new URL(cleaned)
      return url.hostname.toLowerCase()
    }
  } catch { /* not a valid URL */ }
  // "auth-service:3000" or just "auth-service"
  return cleaned.split(":")[0].split("/")[0].toLowerCase().trim()
}

const KNOWN_EXTERNAL_PATTERNS = [
  "stripe.com", "amazonaws.com", "s3.amazonaws.com", "googleapis.com",
  "google.com", "twilio.com", "sendgrid.net", "sendgrid.com", "mailgun.org",
  "mailgun.net", "auth0.com", "okta.com", "okta-emea.com", "firebase.com",
  "firebaseapp.com", "cloudinary.com", "datadoghq.com", "datadog.com",
  "sentry.io", "github.com", "api.github.com", "slack.com", "hooks.slack.com",
  "pusher.com", "algolia.net", "algolia.com", "intercom.io", "intercom.com",
  "hubspot.com", "salesforce.com", "segment.com", "segment.io", "mixpanel.com",
  "amplitude.com", "braintreegateway.com", "paypal.com", "plaid.com",
  "zoom.us", "atlassian.net", "atlassian.com", "postmarkapp.com",
  "mailchimp.com", "klaviyo.com", "zendesk.com", "freshdesk.com",
]

function isExternalHostname(hostname: string): boolean {
  if (!hostname) return false
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return false // IP = internal
  if (!hostname.includes(".")) return false              // no dot = k8s svc name
  if (hostname.endsWith(".local") || hostname.endsWith(".svc") || hostname.includes(".cluster.")) return false
  return KNOWN_EXTERNAL_PATTERNS.some((d) => hostname === d || hostname.endsWith("." + d))
}

function externalDisplayName(hostname: string): string {
  if (hostname.includes("stripe")) return "Stripe"
  if (hostname.includes("sendgrid") || hostname.includes("mailgun") || hostname.includes("postmark") || hostname.includes("mailchimp")) return "Email Provider"
  if (hostname.includes("twilio")) return "Twilio"
  if (hostname.includes("amazonaws") || hostname.includes("aws")) return "AWS"
  if (hostname.includes("googleapis") || hostname.includes("google")) return "Google Cloud"
  if (hostname.includes("auth0")) return "Auth0"
  if (hostname.includes("okta")) return "Okta"
  if (hostname.includes("firebase")) return "Firebase"
  if (hostname.includes("cloudinary")) return "Cloudinary"
  if (hostname.includes("datadog")) return "Datadog"
  if (hostname.includes("sentry")) return "Sentry"
  if (hostname.includes("slack")) return "Slack"
  if (hostname.includes("pusher")) return "Pusher"
  if (hostname.includes("algolia") || hostname.includes("typesense")) return "Search Provider"
  if (hostname.includes("braintree") || hostname.includes("paypal")) return "Payment Gateway"
  if (hostname.includes("plaid")) return "Plaid"
  if (hostname.includes("salesforce") || hostname.includes("hubspot")) return "CRM"
  if (hostname.includes("segment") || hostname.includes("mixpanel") || hostname.includes("amplitude")) return "Analytics"
  if (hostname.includes("intercom") || hostname.includes("zendesk") || hostname.includes("freshdesk")) return "Support Platform"
  return hostname
}

function inferDataTypeFromEnvKey(envKey: string): string {
  const k = envKey.toUpperCase()
  if (k.includes("AUTH") || k.includes("TOKEN") || k.includes("JWT") || k.includes("SESSION") || k.includes("OAUTH")) return "auth token"
  if (k.includes("PAYMENT") || k.includes("STRIPE") || k.includes("BILLING") || k.includes("INVOICE") || k.includes("PCI") || k.includes("BRAINTREE") || k.includes("PAYPAL")) return "financial data"
  if (k.includes("USER") || k.includes("PROFILE") || k.includes("ACCOUNT") || k.includes("CUSTOMER")) return "user data"
  if (k.includes("NOTIFICATION") || k.includes("EMAIL") || k.includes("SMS") || k.includes("PUSH") || k.includes("SENDGRID") || k.includes("MAILGUN") || k.includes("TWILIO")) return "notification content"
  if (k.includes("ORDER") || k.includes("CART") || k.includes("PRODUCT") || k.includes("CATALOG")) return "order/product data"
  if (k.includes("MEDIA") || k.includes("FILE") || k.includes("UPLOAD") || k.includes("STORAGE") || k.includes("S3") || k.includes("CLOUDINARY")) return "media/files"
  if (k.includes("LOG") || k.includes("METRIC") || k.includes("TRACE") || k.includes("MONITOR") || k.includes("DATADOG") || k.includes("SENTRY")) return "telemetry"
  if (k.includes("SEARCH") || k.includes("INDEX") || k.includes("ALGOLIA")) return "search data"
  if (k.includes("DATABASE") || k.includes("DB_") || k.includes("_DSN") || k.includes("_URI") || k.includes("POSTGRES") || k.includes("MONGO") || k.includes("MYSQL")) return "application data"
  if (k.includes("REDIS") || k.includes("CACHE")) return "cached data"
  if (k.includes("KAFKA") || k.includes("RABBIT") || k.includes("AMQP") || k.includes("BROKER")) return "event/message"
  return "service data"
}

// ─── Env file parser ──────────────────────────────────────────────────────────

function parseEnvFileForInventory(content: string): Pick<ServiceInventory,
  "outboundDeps" | "authMechanisms" | "dataClassification" | "dataStores" | "externalIntegrations"
> {
  const outboundDeps: ServiceInventory["outboundDeps"] = []
  const authMechanisms: string[] = []
  const dataClassification: string[] = []
  const dataStores: string[] = []
  const externalIntegrations: string[] = []

  const add = (arr: string[], val: string) => { if (!arr.includes(val)) arr.push(val) }

  for (const line of content.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eqIdx = trimmed.indexOf("=")
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim().toUpperCase()
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "")

    // ── Outbound dependency detection ──────────────────────────────────────
    const isDepKey = /(_URL|_HOST|_ADDR|_ADDRESS|_ENDPOINT|_BASE_URL|_DSN|_URI|_BROKER|_BROKERS|_GRPC_ADDR|_SERVICE_HOST|_CONNECTION_STRING)$/.test(key)
    if (isDepKey && value) {
      const hostname = extractHostnameFromValue(value)
      if (hostname && hostname.length > 1) {
        // Classify as data store if it's a DB/cache/queue
        const isDataStore =
          key.match(/^(DATABASE|DB_|POSTGRES|MYSQL|MONGODB|MONGO_|REDIS_|AMQP|RABBIT|KAFKA|ELASTIC|DYNAMO|CASSANDRA)/) ||
          key.includes("_DATABASE_") || key.endsWith("_DB") || key.endsWith("_DSN") ||
          hostname.match(/^(postgres|postgresql|mysql|mariadb|mongo|mongodb|redis|rabbit|rabbitmq|kafka|elasticsearch|elastic|dynamo|cassandra)/)

        if (isDataStore) {
          const store =
            (key.includes("REDIS") || hostname.startsWith("redis")) ? "Redis" :
            (key.includes("MONGO") || hostname.startsWith("mongo")) ? "MongoDB" :
            (key.includes("KAFKA") || hostname.startsWith("kafka")) ? "Kafka" :
            (key.includes("RABBIT") || key.includes("AMQP") || hostname.startsWith("rabbit")) ? "RabbitMQ" :
            (key.includes("ELASTIC") || hostname.startsWith("elastic")) ? "Elasticsearch" :
            (key.includes("MYSQL") || key.includes("MARIADB") || hostname.startsWith("mysql")) ? "MySQL" :
            "PostgreSQL"
          add(dataStores, store)
        } else {
          const isExt = isExternalHostname(hostname)
          outboundDeps.push({ envKey: key, rawValue: value, hostname, isExternal: isExt })

          // Track external integrations by name
          if (isExt) {
            const name = externalDisplayName(hostname)
            add(externalIntegrations, name)
          }
        }
      }
    }

    // ── Auth mechanisms ────────────────────────────────────────────────────
    if (/JWT|TOKEN_SECRET|ACCESS_SECRET|REFRESH_SECRET/.test(key)) add(authMechanisms, "JWT")
    if (/OAUTH2?|OPENID/.test(key)) add(authMechanisms, "OAuth 2.0")
    if (/OIDC/.test(key)) add(authMechanisms, "OIDC")
    if (/SAML/.test(key)) add(authMechanisms, "SAML")
    if (/(API_KEY|API_SECRET|APIKEY)$/.test(key)) add(authMechanisms, "API Key")
    if (/(SESSION_SECRET|COOKIE_SECRET|SESSION_KEY)/.test(key)) add(authMechanisms, "Session Cookie")
    if (/(MTLS|CLIENT_CERT|TLS_CERT|CLIENT_KEY)/.test(key)) add(authMechanisms, "mTLS")
    if (/BASIC_AUTH/.test(key)) add(authMechanisms, "Basic Auth")

    // ── Data classification ────────────────────────────────────────────────
    if (/STRIPE_|PAYMENT_|BILLING_|PCI_|INVOICE_|BRAINTREE_|PAYPAL_/.test(key)) add(dataClassification, "Financial/PCI")
    if (/\bPII\b|PERSONAL_|GDPR_/.test(key)) add(dataClassification, "PII")
    if (/HEALTH_|PHI_|MEDICAL_|HIPAA_/.test(key)) add(dataClassification, "PHI")
    if (/(CREDENTIAL|PRIVATE_KEY|SECRET_KEY)/.test(key) && !key.startsWith("JWT")) add(dataClassification, "Credentials")

    // ── External integrations from key names ───────────────────────────────
    if (/^STRIPE_/.test(key)) add(externalIntegrations, "Stripe")
    if (/^(SENDGRID_|MAILGUN_|POSTMARK_|MAILCHIMP_|SES_|SMTP_)/.test(key)) add(externalIntegrations, "Email Provider")
    if (/^TWILIO_/.test(key)) add(externalIntegrations, "Twilio")
    if (/^(AWS_|S3_)/.test(key) || key === "AWS_BUCKET_NAME") add(externalIntegrations, "AWS")
    if (/^(GCP_|GOOGLE_CLOUD_|FIREBASE_)/.test(key)) add(externalIntegrations, "Google Cloud")
    if (/^AUTH0_/.test(key)) { add(externalIntegrations, "Auth0"); add(authMechanisms, "Auth0 OAuth 2.0") }
    if (/^OKTA_/.test(key)) { add(externalIntegrations, "Okta"); add(authMechanisms, "Okta SAML/OIDC") }
    if (/^DATADOG_|^DD_API_KEY/.test(key)) add(externalIntegrations, "Datadog")
    if (/^SENTRY_/.test(key)) add(externalIntegrations, "Sentry")
    if (/^PUSHER_/.test(key)) add(externalIntegrations, "Pusher")
    if (/^(ALGOLIA_|TYPESENSE_)/.test(key)) add(externalIntegrations, "Search Provider")
    if (/^(SLACK_|SLACK_WEBHOOK)/.test(key)) add(externalIntegrations, "Slack")
    if (/^(BRAINTREE_|PAYPAL_)/.test(key)) add(externalIntegrations, "Payment Gateway")
    if (/^PLAID_/.test(key)) add(externalIntegrations, "Plaid")
    if (/^(HUBSPOT_|SALESFORCE_)/.test(key)) add(externalIntegrations, "CRM")
    if (/^(SEGMENT_|MIXPANEL_|AMPLITUDE_)/.test(key)) add(externalIntegrations, "Analytics")
  }

  return { outboundDeps, authMechanisms, dataClassification, dataStores, externalIntegrations }
}

// ─── Lightweight docker-compose parse ────────────────────────────────────────
// Only extracts exposed ports and depends_on; doesn't parse full YAML.

function parseDockerComposeLight(content: string): { exposedPorts: number[] } {
  const exposedPorts: number[] = []
  // Port mappings: "3000:3000", '80:8080', - "443:443"
  for (const m of content.matchAll(/["']?(\d{2,5}):(\d{2,5})["']?/g)) {
    const port = parseInt(m[1])
    if (!isNaN(port) && port < 65536 && !exposedPorts.includes(port)) {
      exposedPorts.push(port)
    }
  }
  return { exposedPorts }
}

// ─── Individual repo inventory scan ──────────────────────────────────────────

async function _inventoryScanRepoInner(
  settings: BitbucketSettings,
  repo: BitbucketRepo
): Promise<ServiceInventory> {
  const techStack: string[] = []
  const add = (arr: string[], val: string) => { if (!arr.includes(val)) arr.push(val) }
  let isInternetFacing = false
  let exposedPorts: number[] = []
  let envData: ReturnType<typeof parseEnvFileForInventory> = {
    outboundDeps: [], authMechanisms: [], dataClassification: [], dataStores: [], externalIntegrations: []
  }

  // Fetch all files in parallel
  const [readme, envEx, dc, pkgJson, reqs, goMod] = await Promise.allSettled([
    fetchFile(settings, repo.slug, repo.mainBranch, "README.md")
      .then(c => c ?? fetchFile(settings, repo.slug, repo.mainBranch, "readme.md")),
    // Try multiple env file names
    (async () => {
      for (const name of [".env.example", ".env.sample", ".env.template", ".env.dist"]) {
        const c = await fetchFile(settings, repo.slug, repo.mainBranch, name)
        if (c) return c
      }
      return null
    })(),
    // Try multiple docker-compose names
    (async () => {
      for (const name of ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"]) {
        const c = await fetchFile(settings, repo.slug, repo.mainBranch, name)
        if (c) return c
      }
      return null
    })(),
    fetchFile(settings, repo.slug, repo.mainBranch, "package.json"),
    fetchFile(settings, repo.slug, repo.mainBranch, "requirements.txt"),
    fetchFile(settings, repo.slug, repo.mainBranch, "go.mod"),
  ])

  // Process env file (most important for connection discovery)
  if (envEx.status === "fulfilled" && envEx.value) {
    envData = parseEnvFileForInventory(envEx.value)
  }

  // Process docker-compose for internet-facing detection
  if (dc.status === "fulfilled" && dc.value) {
    const dcParsed = parseDockerComposeLight(dc.value)
    exposedPorts = dcParsed.exposedPorts
    isInternetFacing = exposedPorts.length > 0
  }

  // Process package.json for tech stack
  if (pkgJson.status === "fulfilled" && pkgJson.value) {
    try {
      const r = parsePackageJson(pkgJson.value)
      for (const t of r.techStack) add(techStack, t)
      for (const a of r.authMechanisms) if (!envData.authMechanisms.includes(a)) envData.authMechanisms.push(a)
    } catch { /* ignore */ }
  }

  // Process requirements.txt
  if (reqs.status === "fulfilled" && reqs.value) {
    const r = parseRequirementsTxt(reqs.value)
    for (const t of r.techStack) add(techStack, t)
  }

  // Process go.mod
  if (goMod.status === "fulfilled" && goMod.value) {
    const r = parseGoMod(goMod.value)
    for (const t of r.techStack) add(techStack, t)
  }

  // If no env file but package.json exists, try to infer tech from it
  const hasAnyFile =
    (readme.status === "fulfilled" && readme.value) ||
    (envEx.status === "fulfilled" && envEx.value) ||
    (pkgJson.status === "fulfilled" && pkgJson.value) ||
    (reqs.status === "fulfilled" && reqs.value) ||
    (goMod.status === "fulfilled" && goMod.value)

  return {
    slug: repo.slug,
    fullName: repo.fullName,
    description: (readme.status === "fulfilled" && readme.value
      ? readme.value.slice(0, 400).replace(/\n+/g, " ").trim()
      : repo.description ?? "").slice(0, 400),
    mainBranch: repo.mainBranch,
    techStack: [...new Set(techStack)],
    isInternetFacing,
    exposedPorts,
    authMechanisms: [...new Set(envData.authMechanisms)],
    dataClassification: [...new Set(envData.dataClassification)],
    outboundDeps: envData.outboundDeps,
    dataStores: [...new Set(envData.dataStores)],
    externalIntegrations: [...new Set(envData.externalIntegrations)],
    scanStatus: hasAnyFile ? "ok" : "no_files",
  }
}

async function inventoryScanRepo(
  settings: BitbucketSettings,
  repo: BitbucketRepo,
  timeoutMs = 15000
): Promise<ServiceInventory> {
  try {
    return await Promise.race([
      _inventoryScanRepoInner(settings, repo),
      new Promise<ServiceInventory>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), timeoutMs)
      ),
    ])
  } catch {
    return {
      slug: repo.slug,
      fullName: repo.fullName,
      description: repo.description ?? "",
      mainBranch: repo.mainBranch,
      techStack: [],
      isInternetFacing: false,
      exposedPorts: [],
      authMechanisms: [],
      dataClassification: [],
      outboundDeps: [],
      dataStores: [],
      externalIntegrations: [],
      scanStatus: "timeout",
    }
  }
}

// ─── Service dependency graph builder ────────────────────────────────────────

function buildServiceDependencyGraph(services: ServiceInventory[]): ServiceEdge[] {
  const edges: ServiceEdge[] = []
  const slugSet = new Set(services.map((s) => s.slug))

  for (const svc of services) {
    for (const dep of svc.outboundDeps) {
      if (dep.isExternal) {
        // Edge to external entity
        const extName = externalDisplayName(dep.hostname)
        edges.push({
          from: svc.slug,
          to: extName,
          dataType: inferDataTypeFromEnvKey(dep.envKey),
          envKey: dep.envKey,
          isExternal: true,
          encrypted: dep.rawValue.startsWith("https://") || dep.rawValue.startsWith("wss://"),
        })
        continue
      }

      // Try to match hostname to a known service slug
      const hostname = dep.hostname
      if (!hostname || hostname.length < 2) continue

      // Match strategies: exact → contains → partial
      let target = services.find((s) => s.slug === hostname)
      if (!target) target = services.find((s) => s.slug.replace(/_/g, "-") === hostname)
      if (!target) target = services.find((s) =>
        s.slug.includes(hostname) || hostname.includes(s.slug) ||
        s.slug.replace(/-/g, "").includes(hostname.replace(/-/g, "")) ||
        hostname.replace(/-/g, "").includes(s.slug.replace(/-/g, ""))
      )

      if (target && target.slug !== svc.slug) {
        // Avoid duplicate edges
        const exists = edges.some((e) => e.from === svc.slug && e.to === target!.slug && e.envKey === dep.envKey)
        if (!exists) {
          edges.push({
            from: svc.slug,
            to: target.slug,
            dataType: inferDataTypeFromEnvKey(dep.envKey),
            envKey: dep.envKey,
            isExternal: false,
            encrypted: dep.rawValue.startsWith("https://") || !dep.rawValue.includes("://"),
          })
        }
      } else if (!slugSet.has(hostname) && hostname.length > 2 && !hostname.match(/^\d/)) {
        // Unknown target — record as unresolved external
        edges.push({
          from: svc.slug,
          to: hostname,
          dataType: inferDataTypeFromEnvKey(dep.envKey),
          envKey: dep.envKey,
          isExternal: true,
          encrypted: dep.rawValue.startsWith("https://"),
        })
      }
    }
  }

  return edges
}

// ─── Domain clustering ────────────────────────────────────────────────────────

function clusterByDomain(services: ServiceInventory[]): ServiceDomain[] {
  if (services.length === 0) return []

  // Detect dominant workspace prefix (present in >40% of repos)
  const firstParts = services.map((s) => s.slug.replace(/_/g, "-").split("-")[0])
  const prefixCount = new Map<string, number>()
  for (const p of firstParts) prefixCount.set(p, (prefixCount.get(p) ?? 0) + 1)
  const dominantPrefix = [...prefixCount.entries()]
    .find(([, count]) => count / services.length > 0.4)?.[0]

  const domainMap = new Map<string, ServiceInventory[]>()

  for (const svc of services) {
    const parts = svc.slug.replace(/_/g, "-").split("-")
    let domainParts = parts
    if (dominantPrefix && parts[0] === dominantPrefix) {
      domainParts = parts.slice(1)
    }
    // Use first 1-2 meaningful parts as domain key
    const domain = domainParts.length >= 2
      ? domainParts.slice(0, 2).join("-")
      : (domainParts[0] ?? "misc")

    if (!domainMap.has(domain)) domainMap.set(domain, [])
    domainMap.get(domain)!.push(svc)
  }

  // Build domain list; merge singletons into "platform"
  const domains: ServiceDomain[] = []
  const small: ServiceInventory[] = []

  for (const [name, svcs] of domainMap) {
    if (svcs.length >= 2) {
      const words = name.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      domains.push({
        name: name.replace(/-/g, "_"),
        displayName: words.join(" ") + " Domain",
        services: svcs,
      })
    } else {
      small.push(...svcs)
    }
  }

  if (small.length > 0) {
    domains.push({ name: "platform", displayName: "Platform / Shared Services", services: small })
  }

  // Sort: largest domain first
  return domains.sort((a, b) => b.services.length - a.services.length)
}

// ─── Deep scan target selection ───────────────────────────────────────────────

function selectDeepScanTargets(
  services: ServiceInventory[],
  edges: ServiceEdge[],
  maxCount = 15
): string[] {
  const scores = new Map<string, number>()

  for (const svc of services) {
    let score = 0
    const inbound = edges.filter((e) => e.to === svc.slug && !e.isExternal).length
    score += inbound * 4            // most-called = most critical
    if (svc.isInternetFacing) score += 6   // public-facing → highest risk
    score += svc.authMechanisms.length * 3 // handles auth
    score += svc.dataClassification.length * 3  // handles sensitive data
    score += svc.dataStores.length * 2     // owns data
    score += svc.externalIntegrations.length * 2
    score += svc.outboundDeps.length       // complex service
    scores.set(svc.slug, score)
  }

  return [...services]
    .sort((a, b) => (scores.get(b.slug) ?? 0) - (scores.get(a.slug) ?? 0))
    .slice(0, maxCount)
    .map((s) => s.slug)
}

// ─── Main export: comprehensive project scan ──────────────────────────────────

export async function scanProjectComprehensive(
  settings: BitbucketSettings,
  repos: BitbucketRepo[]
): Promise<ProjectScanResult> {
  const totalRepos = repos.length

  // ── Phase 1: Inventory scan ALL repos in batches of 20 ──────────────────
  const INVENTORY_BATCH = 20
  const services: ServiceInventory[] = []

  for (let i = 0; i < repos.length; i += INVENTORY_BATCH) {
    const batch = repos.slice(i, i + INVENTORY_BATCH)
    const results = await Promise.allSettled(
      batch.map((repo) => inventoryScanRepo(settings, repo, 15000))
    )
    for (const r of results) {
      if (r.status === "fulfilled") services.push(r.value)
    }
  }

  const successCount = services.filter((s) => s.scanStatus !== "timeout").length
  const timeoutCount = services.filter((s) => s.scanStatus === "timeout").length

  // ── Phase 2: Build dependency graph ─────────────────────────────────────
  const edges = buildServiceDependencyGraph(services)

  // ── Phase 3: Cluster into logical domains ────────────────────────────────
  const domains = clusterByDomain(services)

  // ── Phase 4: Deep scan top repos (by security score) ────────────────────
  const deepScanSlugs = selectDeepScanTargets(services, edges, 15)
  const deepScannedRepos: ProjectScanResult["deepScannedRepos"] = []
  const DEEP_BATCH = 5

  for (let i = 0; i < deepScanSlugs.length; i += DEEP_BATCH) {
    const batch = deepScanSlugs.slice(i, i + DEEP_BATCH)
    const results = await Promise.allSettled(
      batch.map(async (slug) => {
        const repo = repos.find((r) => r.slug === slug)
        if (!repo) return null
        try {
          const scan = await Promise.race([
            scanRepository(settings, slug, repo.mainBranch, true),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 18000)),
          ])
          return {
            slug,
            fullName: repo.fullName,
            codeContext: scan.codeContext ?? "",
            contextFilesRead: scan.contextFilesRead ?? [],
          }
        } catch {
          return { slug, fullName: repo.fullName, codeContext: "", contextFilesRead: [] }
        }
      })
    )
    for (const r of results) {
      if (r.status === "fulfilled" && r.value?.codeContext) {
        deepScannedRepos.push(r.value)
      }
    }
  }

  return { services, edges, domains, deepScannedRepos, totalRepos, successCount, timeoutCount }
}
