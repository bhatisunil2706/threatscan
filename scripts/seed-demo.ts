/**
 * Demo data: three sample systems analysed with the real engine in library
 * mode (no AI provider needed), covering STRIDE, LINDDUN (privacy) and AI.
 *
 *   npx tsx scripts/seed-demo.ts            # add demo projects
 *   npx tsx scripts/seed-demo.ts --reset    # remove demo projects, then add them again
 *
 * Projects are owned by SEED_ADMIN_EMAIL, or the first Admin account.
 * Only projects whose names start with "Demo: " are ever removed.
 */

import "dotenv/config"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { buildDraftDfd, type DraftInput } from "@/lib/analysis/dfd"
import { runAnalysis } from "@/lib/analysis/engine"
import type { Framework } from "@/lib/analysis/library"
import { refreshRiskScore, saveAnalysis } from "@/lib/analysis/persist"

const PREFIX = "Demo: "
const DAY = 24 * 60 * 60 * 1000

type DemoSystem = {
  name: string
  description: string
  criticality: string
  tags: string[]
  modelName: string
  frameworks: Framework[]
  systemDescription: string
  complianceReqs: string[]
  deploymentModel: Record<string, string>
  authMechanisms: string[]
  input: Required<Pick<DraftInput, "techStack" | "dataClassification" | "userRoles" | "externalDeps">> & DraftInput
  /** Share of threats already resolved, to give each demo system a different maturity */
  progress: number
  stale?: string[]
  repo?: { provider: string; repo: string; checks: Array<{ pr: number; title: string; verdict: string; signals: string[]; reasons: string[] }> }
}

const SYSTEMS: DemoSystem[] = [
  {
    name: `${PREFIX}Payments Platform`,
    description: "Customer-facing checkout and payments API handling card payments, refunds and customer accounts.",
    criticality: "Mission-Critical",
    tags: ["payments", "pci-dss", "gdpr"],
    modelName: "Checkout v2",
    frameworks: ["STRIDE", "LINDDUN"],
    progress: 0.6,
    systemDescription:
      "A React web app calls a Node.js payments API behind an API gateway. The API stores customers and transactions in PostgreSQL, keeps sessions in Redis, charges cards through Stripe and sends receipts through SendGrid. Admins use a back-office console to issue refunds.",
    complianceReqs: ["PCI-DSS", "GDPR"],
    deploymentModel: { environment: "Production", hosting: "AWS", region: "eu-west-1" },
    authMechanisms: ["OIDC", "JWT"],
    input: {
      techStack: ["React", "Node.js", "PostgreSQL", "Redis", "Stripe", "SendGrid"],
      dataClassification: ["PII", "Financial", "Credentials"],
      userRoles: ["Customer", "Support Admin"],
      externalDeps: ["Stripe", "SendGrid"],
      networkTopology: {
        services: [
          { name: "Web App", type: "Frontend", internetFacing: true, auth: "OIDC", description: "Customer checkout UI" },
          { name: "Payments API", type: "REST API", internetFacing: true, auth: "JWT", description: "Card payments, refunds and customer profiles" },
          { name: "Admin Console", type: "Frontend", internetFacing: true, auth: "OIDC + MFA", description: "Back-office console for refunds and customer lookups" },
          { name: "Payments DB", type: "Database", internetFacing: false, auth: "Password", description: "Customers, addresses and transactions" },
          { name: "Session Cache", type: "Cache", internetFacing: false, auth: "None", description: "Session tokens" },
          { name: "Audit Logs", type: "File Storage", internetFacing: false, auth: "IAM", description: "Audit log archive for admin actions" },
          { name: "Stripe", type: "External API", internetFacing: false, auth: "API Key", description: "Card processor" },
          { name: "SendGrid", type: "External API", internetFacing: false, auth: "API Key", description: "Receipt emails" },
        ],
        connections: [
          { from: "Web App", to: "Payments API", protocol: "HTTPS", dataTransferred: "PII, Financial", encrypted: true },
          { from: "Admin Console", to: "Payments API", protocol: "HTTPS", dataTransferred: "PII", encrypted: true },
          { from: "Payments API", to: "Payments DB", protocol: "SQL", dataTransferred: "PII, Financial", encrypted: false },
          { from: "Payments API", to: "Session Cache", protocol: "Redis", dataTransferred: "Credentials", encrypted: false },
          { from: "Payments API", to: "Audit Logs", protocol: "HTTPS", dataTransferred: "audit events", encrypted: true },
          { from: "Payments API", to: "Stripe", protocol: "HTTPS", dataTransferred: "Financial card tokens", encrypted: true },
          { from: "Payments API", to: "SendGrid", protocol: "HTTPS", dataTransferred: "PII email address", encrypted: true },
        ],
      },
    },
    stale: ["New services: Fraud Scoring Service (Background Worker)", "New external dependencies: Sift"],
    repo: {
      provider: "github",
      repo: "northwind/payments-api",
      checks: [
        { pr: 142, title: "Add refund approval endpoint for admins", verdict: "REQUIRED", signals: ["auth_changes", "new_api_endpoint", "processes_payments"], reasons: ["Adds a privileged refund endpoint that moves money.", "Changes role checks in the admin middleware."] },
        { pr: 139, title: "Fix typo in receipt email template", verdict: "NOT_REQUIRED", signals: [], reasons: ["Only templates and copy changed."] },
      ],
    },
  },
  {
    name: `${PREFIX}Customer Support Assistant`,
    description: "LLM-based support chat that answers questions from help articles and can look up and update tickets.",
    criticality: "High",
    tags: ["ai", "llm", "gdpr"],
    modelName: "Assistant launch",
    frameworks: ["STRIDE", "LINDDUN", "AI"],
    progress: 0.15,
    systemDescription:
      "Customers chat with an assistant built on FastAPI. It uses Claude through the Anthropic API with tool calling to read and update tickets in the CRM, and retrieves help-centre articles from a Qdrant vector index. Conversations are stored for quality review.",
    complianceReqs: ["GDPR", "SOC 2"],
    deploymentModel: { environment: "Production", hosting: "GCP", region: "europe-west1" },
    authMechanisms: ["OIDC"],
    input: {
      techStack: ["Python", "FastAPI", "Anthropic", "Qdrant", "PostgreSQL"],
      dataClassification: ["PII"],
      userRoles: ["Customer", "Support Agent"],
      externalDeps: [],
      networkTopology: {
        services: [
          { name: "Chat Widget", type: "Frontend", internetFacing: true, auth: "OIDC", description: "Embedded chat UI" },
          { name: "Support Assistant", type: "REST API", internetFacing: true, auth: "OIDC", description: "LLM agent using Claude with tool calling to read and update CRM tickets" },
          { name: "Help Index", type: "Database", internetFacing: false, auth: "API Key", description: "Qdrant vector store of help-centre article embeddings" },
          { name: "CRM DB", type: "Database", internetFacing: false, auth: "Password", description: "Customer records and tickets (PII)" },
          { name: "Conversation Store", type: "Database", internetFacing: false, auth: "IAM", description: "Chat transcripts kept for quality review (PII)" },
          { name: "Anthropic API", type: "External API", internetFacing: false, auth: "API Key", description: "Claude LLM" },
        ],
        connections: [
          { from: "Chat Widget", to: "Support Assistant", protocol: "HTTPS", dataTransferred: "PII chat messages", encrypted: true },
          { from: "Help Index", to: "Support Assistant", protocol: "gRPC", dataTransferred: "retrieved chunks", encrypted: true },
          { from: "Support Assistant", to: "CRM DB", protocol: "SQL", dataTransferred: "PII tickets", encrypted: true },
          { from: "Support Assistant", to: "Conversation Store", protocol: "SQL", dataTransferred: "PII transcripts", encrypted: true },
          { from: "Support Assistant", to: "Anthropic API", protocol: "HTTPS", dataTransferred: "PII prompts", encrypted: true },
        ],
      },
    },
  },
  {
    name: `${PREFIX}Nightly Reporting Job`,
    description: "Internal batch job that builds finance reports from the order warehouse.",
    criticality: "Medium",
    tags: ["internal", "batch"],
    modelName: "Initial analysis",
    frameworks: ["STRIDE"],
    progress: 0.9,
    systemDescription:
      "A Python job runs nightly inside the private network, reads orders from the warehouse database and writes CSV reports to an internal file share for the finance team.",
    complianceReqs: ["SOC 2"],
    deploymentModel: { environment: "Production", hosting: "On-premises" },
    authMechanisms: ["Service account"],
    input: {
      techStack: ["Python", "PostgreSQL"],
      dataClassification: ["Internal", "Financial"],
      userRoles: [],
      externalDeps: [],
      networkTopology: {
        services: [
          { name: "Report Job", type: "Background Worker", internetFacing: false, auth: "Service account", description: "Builds nightly finance reports" },
          { name: "Warehouse DB", type: "Database", internetFacing: false, auth: "Password", description: "Order history" },
          { name: "Report Share", type: "File Storage", internetFacing: false, auth: "Service account", description: "CSV reports" },
        ],
        connections: [
          { from: "Warehouse DB", to: "Report Job", protocol: "SQL", dataTransferred: "Financial orders", encrypted: true },
          { from: "Report Job", to: "Report Share", protocol: "SMB", dataTransferred: "Financial reports", encrypted: false },
        ],
      },
    },
  },
]

async function main() {
  const reset = process.argv.includes("--reset")
  const email = process.env.SEED_ADMIN_EMAIL
  const admin = email
    ? await prisma.user.findUnique({ where: { email } })
    : await prisma.user.findFirst({ where: { globalRole: "ADMIN" }, orderBy: { createdAt: "asc" } })
  if (!admin) {
    throw new Error(
      email ? `No user with email ${email}` : "No Admin account found. Register at /register first (the first account becomes Admin)."
    )
  }

  const existing = await prisma.project.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true, name: true } })
  if (existing.length && !reset) {
    console.log(`Demo projects already exist (${existing.map((p) => p.name).join(", ")}). Run with --reset to recreate them.`)
    return
  }
  if (existing.length) {
    await prisma.project.deleteMany({ where: { id: { in: existing.map((p) => p.id) } } })
    console.log(`Removed ${existing.length} demo project(s)`)
  }

  for (const [i, s] of SYSTEMS.entries()) {
    // Spread over the last two months so trend charts have a history
    const createdAt = new Date(Date.now() - [58, 40, 24][i % 3] * DAY)
    const project = await prisma.project.create({
      data: {
        name: s.name,
        description: s.description,
        status: i === 2 ? "APPROVED" : "IN_REVIEW",
        businessCriticality: s.criticality,
        tags: s.tags,
        creatorId: admin.id,
        ownerId: admin.id,
        createdAt,
      },
    })

    const dfd = buildDraftDfd(s.input)
    const tm = await prisma.threatModel.create({
      data: {
        projectId: project.id,
        createdById: admin.id,
        name: s.modelName,
        systemDescription: s.systemDescription,
        techStack: s.input.techStack,
        dataClassification: s.input.dataClassification,
        userRoles: s.input.userRoles,
        externalDeps: s.input.externalDeps,
        complianceReqs: s.complianceReqs,
        deploymentModel: s.deploymentModel,
        authMechanisms: s.authMechanisms,
        networkTopology: s.input.networkTopology as unknown as Prisma.InputJsonValue,
        dfd: { ...dfd, source: "manual" } as unknown as Prisma.InputJsonValue,
        dfdConfirmedAt: createdAt,
        engines: s.frameworks,
        analysisStatus: "ANALYZING",
        reviewStatus: "PENDING_REVIEW",
        createdAt,
      },
    })

    const result = await runAnalysis(
      dfd,
      {
        systemDescription: s.systemDescription,
        techStack: s.input.techStack,
        dataClassification: s.input.dataClassification,
        userRoles: s.input.userRoles,
        complianceReqs: s.complianceReqs,
        deploymentModel: s.deploymentModel,
        authMechanisms: s.authMechanisms,
      },
      { frameworks: s.frameworks, mode: "library" }
    )
    await saveAnalysis(tm.id, result)
    await prisma.threatModel.update({ where: { id: tm.id }, data: { aiProvider: "library (demo seed)" } })

    // Make the dashboard look lived-in: the riskiest threats get fixed first, a
    // few are in progress or accepted, the rest are open
    const threats = await prisma.threat.findMany({ where: { threatModelId: tm.id }, orderBy: [{ riskScore: "desc" }, { fingerprint: "asc" }] })
    const resolved = Math.round(threats.length * s.progress)
    for (const [k, t] of threats.entries()) {
      const found = new Date(createdAt.getTime() + (Date.now() - createdAt.getTime()) * Math.pow(((k * 37) % 100) / 100, 1.6))
      const status =
        k < resolved && k % 7 !== 3
          ? "RESOLVED"
          : k < resolved + 4 || k % 7 === 3
            ? "IN_PROGRESS"
            : t.riskLevel === "LOW" && k % 2 === 0
              ? "ACCEPTED"
              : "OPEN"
      await prisma.threat.update({
        where: { id: t.id },
        data: {
          mitigationStatus: status,
          assigneeId: k % 3 === 0 ? admin.id : null,
          mitigationNotes: status === "RESOLVED" ? "Fixed and verified in staging." : null,
          // Found at different times since the model was created (more of them early on), so trends have a shape
          createdAt: found,
          updatedAt: new Date(Math.min(Date.now(), found.getTime() + (k % 10) * DAY)),
        },
      })
    }
    await refreshRiskScore(tm.id)

    await prisma.comment.createMany({
      data: [
        { threatModelId: tm.id, userId: admin.id, content: "Diagram reviewed with the team; zones and flows match production." },
        { threatModelId: tm.id, userId: admin.id, content: "Critical items are owned for this sprint; the rest go into the backlog." },
      ],
    })

    if (s.stale) {
      await prisma.threatModel.update({
        where: { id: tm.id },
        data: {
          staleSince: new Date(Date.now() - 2 * DAY),
          driftSummary: { repo: s.repo?.repo ?? "", provider: s.repo?.provider ?? "", detectedAt: new Date(Date.now() - 2 * DAY).toISOString(), lines: s.stale },
        },
      })
    }
    if (s.repo) {
      const repo = await prisma.projectRepository.create({
        data: {
          projectId: project.id,
          provider: s.repo.provider,
          repo: s.repo.repo,
          defaultBranch: "main",
          threatModelId: tm.id,
          createdById: admin.id,
          lastScannedAt: new Date(Date.now() - 2 * DAY),
        },
      })
      for (const [n, c] of s.repo.checks.entries()) {
        await prisma.prCheck.create({
          data: {
            repositoryId: repo.id,
            prNumber: c.pr,
            headSha: `demo${c.pr}`,
            title: c.title,
            url: `https://github.com/${s.repo.repo}/pull/${c.pr}`,
            verdict: c.verdict,
            signals: c.signals,
            reasons: c.reasons,
            createdAt: new Date(Date.now() - (n + 1) * DAY),
          },
        })
      }
    }

    const byFw = s.frameworks.map((f) => `${f} ${result.threats.filter((t) => t.framework === f).length}`).join(", ")
    console.log(`${s.name}: ${result.threats.length} threats (${byFw})`)
  }
  console.log(`\nDone. Demo projects are owned by ${admin.email}.`)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
