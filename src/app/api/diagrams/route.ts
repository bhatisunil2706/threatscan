import { NextResponse } from "next/server"
import { z } from "zod"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canRunAnalysis, canAccessProject, projectIdForThreatModel } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import {
  getBitbucketSettings,
  scanRepository,
  listRepositoriesByProject,
  scanProjectComprehensive,
} from "@/lib/integrations/bitbucket"
import { runDiagramGeneration, runProjectDiagramSet } from "@/lib/ai/diagrams"
import type { NextRequest } from "next/server"
import type { DiagramType } from "@/lib/ai/diagram-types"

export const dynamic = "force-dynamic"

// ─── GET /api/diagrams ────────────────────────────────────────────────────────
// Returns all standalone diagrams created by the current user, newest first.
// Optional query param: ?threatModelId=xxx — returns only diagrams tagged to that TM.

export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const threatModelId = searchParams.get("threatModelId")

  // Tagged diagrams are visible only to users who can see the threat model's project
  if (threatModelId) {
    const projectId = await projectIdForThreatModel(threatModelId)
    if (!(await canAccessProject(authCtx, projectId))) {
      return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
    }
  }

  const where = threatModelId
    ? { threatModelId }                        // access checked above
    : { createdById: authCtx.id }

  const diagrams = await prisma.diagram.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      diagramType: true,
      scope: true,
      title: true,
      mermaidCode: true,
      notes: true,
      repoSlug: true,
      repoFullName: true,
      branch: true,
      contextFiles: true,
      createdAt: true,
      threatModelId: true,
      threatModel: {
        select: {
          id: true,
          name: true,
          project: { select: { id: true, name: true } },
        },
      },
      createdBy: { select: { name: true, email: true } },
    },
  })

  return NextResponse.json({ diagrams })
}

// ─── POST /api/diagrams ───────────────────────────────────────────────────────
// Two modes:
//   1. Single-repo:  { diagramType, repoSlug, repoFullName?, branch? }
//   2. Multi-repo:   { diagramType, projectKey, projectName? }
//      Scans ALL repos in the Bitbucket project on their default branches.

const generateSchema = z.union([
  // Single-repo mode
  z.object({
    diagramType: z.enum(["HLD", "LLD", "SEQUENCE", "ER", "DFD"]),
    repoSlug: z.string().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Invalid repository slug"),
    repoFullName: z.string().optional(),
    branch: z.string().min(1).max(200).default("main"),
    projectKey: z.undefined().optional(),
  }),
  // Multi-repo (project) mode
  z.object({
    diagramType: z.enum(["HLD", "LLD", "SEQUENCE", "ER", "DFD"]),
    projectKey: z.string().min(1).max(50).regex(/^[A-Za-z0-9_]+$/, "Invalid project key"),
    projectName: z.string().optional(),
    repoSlug: z.undefined().optional(),
  }),
])

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const rl = rateLimit(`diagrams-standalone:${ip}`, { limit: 10, windowMs: 60_000 })
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })

  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  if (!canRunAnalysis(authCtx.globalRole)) {
    return NextResponse.json(
      { error: "Access denied: Security Champion role or above required to generate diagrams." },
      { status: 403 }
    )
  }

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const parsed = generateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const data = parsed.data
  const diagramType = data.diagramType as DiagramType

  // Check Bitbucket is configured
  const bbSettings = await getBitbucketSettings()
  if (!bbSettings) {
    return NextResponse.json(
      {
        error: "Bitbucket not configured.",
        detail: "Go to Dashboard → Integrations and add your Bitbucket workspace, username, and App Password.",
        code: "BITBUCKET_NOT_CONFIGURED",
      },
      { status: 404 }
    )
  }

  // ── Mode: Multi-repo (project) — generates HLD + DFD + LLD diagram set ────
  if (data.projectKey) {
    const { projectKey, projectName } = data
    const displayName = projectName ?? projectKey

    let repos
    try {
      repos = await listRepositoriesByProject(bbSettings, projectKey)
    } catch (err: unknown) {
      const msg = (err as Error).message ?? "Failed to list project repos"
      return NextResponse.json({ error: `Failed to list repositories in project: ${msg}` }, { status: 500 })
    }

    if (!repos.length) {
      return NextResponse.json(
        { error: `No repositories found in Bitbucket project "${projectKey}".` },
        { status: 422 }
      )
    }

    // Phase 1–4: Comprehensive scan (inventory all repos + dependency graph + deep scan top 15)
    let projectScan
    try {
      projectScan = await scanProjectComprehensive(bbSettings, repos)
    } catch (err: unknown) {
      const msg = (err as Error).message ?? "Project scan failed"
      if (msg.includes("403") || msg.includes("401")) {
        return NextResponse.json(
          { error: "Bitbucket authentication failed. Check your username and App Password in Integrations." },
          { status: 401 }
        )
      }
      return NextResponse.json({ error: `Repository scan failed: ${msg}` }, { status: 500 })
    }

    if (projectScan.successCount === 0) {
      return NextResponse.json(
        { error: "No repositories could be scanned. Check project key and repo access permissions." },
        { status: 422 }
      )
    }

    // Generate HLD + DFD + LLD in parallel
    let diagramSet
    try {
      diagramSet = await runProjectDiagramSet(projectScan, displayName)
    } catch (err: unknown) {
      const msg = (err as Error).message ?? "Generation failed"
      return NextResponse.json({ error: `AI generation failed: ${msg}` }, { status: 500 })
    }

    // Save all 3 diagrams to DB
    const allContextFiles = projectScan.deepScannedRepos.flatMap((r) =>
      r.contextFilesRead.map((f) => `${r.slug}/${f}`)
    )
    const branchList = [...new Set(repos.map((r) => r.mainBranch))].join(",")
    const userId = token.id as string

    const [savedHLD, savedDFD, savedLLD] = await Promise.all([
      prisma.diagram.create({
        data: {
          id: crypto.randomUUID(),
          diagramType: "HLD",
          scope: `project:${projectKey}`,
          title: `${displayName}_HLD`,
          mermaidCode: diagramSet.hld.mermaidCode,
          notes: diagramSet.hld.notes,
          repoSlug: projectKey,
          repoFullName: displayName,
          branch: branchList,
          contextFiles: allContextFiles,
          createdById: userId,
        },
        include: { createdBy: { select: { name: true, email: true } } },
      }),
      prisma.diagram.create({
        data: {
          id: crypto.randomUUID(),
          diagramType: "DFD",
          scope: `project:${projectKey}`,
          title: `${displayName}_DFD`,
          mermaidCode: diagramSet.dfd.mermaidCode,
          notes: diagramSet.dfd.notes,
          repoSlug: projectKey,
          repoFullName: displayName,
          branch: branchList,
          contextFiles: allContextFiles,
          createdById: userId,
        },
        include: { createdBy: { select: { name: true, email: true } } },
      }),
      prisma.diagram.create({
        data: {
          id: crypto.randomUUID(),
          diagramType: "LLD",
          scope: `project:${projectKey}`,
          title: `${displayName}_LLD`,
          mermaidCode: diagramSet.lld.mermaidCode,
          notes: diagramSet.lld.notes,
          repoSlug: projectKey,
          repoFullName: displayName,
          branch: branchList,
          contextFiles: allContextFiles,
          createdById: userId,
        },
        include: { createdBy: { select: { name: true, email: true } } },
      }),
    ])

    return NextResponse.json({
      diagrams: [savedHLD, savedDFD, savedLLD],
      provider: diagramSet.hld.provider,
      reposScanned: repos.map((r) => r.fullName),
      scanStats: diagramSet.scanStats,
    })
  }

  // ── Mode: Single-repo ────────────────────────────────────────────────────────
  const { repoSlug, repoFullName, branch } = data as {
    repoSlug: string
    repoFullName?: string
    branch: string
  }

  let codeContext = ""
  let contextFiles: string[] = []
  let readmeContent: string | undefined

  try {
    const scanResult = await scanRepository(bbSettings, repoSlug, branch, true)
    codeContext = scanResult.codeContext ?? ""
    contextFiles = scanResult.contextFilesRead ?? []
    readmeContent = scanResult.readmeContent
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Scan failed"
    if (msg.includes("403") || msg.includes("401")) {
      return NextResponse.json(
        { error: "Bitbucket authentication failed. Check your username and App Password in Integrations." },
        { status: 401 }
      )
    }
    return NextResponse.json({ error: `Repository scan failed: ${msg}` }, { status: 500 })
  }

  if (!codeContext) {
    return NextResponse.json(
      { error: "Repository scan returned no readable source files. Check the repo slug and branch." },
      { status: 422 }
    )
  }

  const systemDescription = readmeContent
    ? readmeContent.slice(0, 3000)
    : `Repository: ${repoFullName ?? repoSlug} (branch: ${branch})`

  let diagramResult
  try {
    diagramResult = await runDiagramGeneration({
      diagramType,
      scope: "repo",
      systemDescription,
      techStack: [],
      dataClassification: [],
      authMechanisms: [],
      deploymentModel: {},
      networkTopology: undefined,
      codeContext,
    })
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Generation failed"
    return NextResponse.json({ error: `AI generation failed: ${msg}` }, { status: 500 })
  }

  const saved = await prisma.diagram.create({
    data: {
      id: crypto.randomUUID(),
      diagramType,
      scope: "repo",
      title: `${(repoFullName ?? repoSlug).replace(/^[^/]+\//, "")}_${diagramType}`,
      mermaidCode: diagramResult.mermaidCode,
      notes: diagramResult.notes,
      repoSlug,
      repoFullName: repoFullName ?? null,
      branch,
      contextFiles,
      createdById: token.id as string,
    },
    include: {
      createdBy: { select: { name: true, email: true } },
    },
  })

  return NextResponse.json({
    diagram: saved,
    provider: diagramResult.provider,
  })
}
