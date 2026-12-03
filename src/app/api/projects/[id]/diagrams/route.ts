import { NextResponse } from "next/server"
import { z } from "zod"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canRunAnalysis, canAccessProject } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { getBitbucketSettings, scanRepository } from "@/lib/integrations/bitbucket"
import { runDiagramGeneration } from "@/lib/ai/diagrams"
import type { NextRequest } from "next/server"
import type { DiagramType, NetworkTopology } from "@/lib/ai/diagrams"

export const dynamic = "force-dynamic"

// ─── GET /api/projects/:id/diagrams ──────────────────────────────────────────
// Returns all saved diagrams for the project, newest first.

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!(await canAccessProject(authCtx, id))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const diagrams = await prisma.projectDiagram.findMany({
    where: { projectId: id },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { name: true, email: true } },
    },
  })

  return NextResponse.json({ diagrams })
}

// ─── POST /api/projects/:id/diagrams ─────────────────────────────────────────
// Reads the Bitbucket repo via Deep Scan, calls AI, saves and returns the diagram.

const generateSchema = z.object({
  diagramType: z.enum(["HLD", "LLD", "SEQUENCE", "ER", "DFD"]),
  scope: z.string().min(1).max(200),    // "project" or a service name
  repoSlug: z.string().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Invalid repository slug"),
  branch: z.string().min(1).max(200).default("main"),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req)
  const rl = rateLimit(`diagrams-gen:${ip}`, { limit: 10, windowMs: 60_000 })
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

  const { id: projectId } = await params
  if (!(await canAccessProject(authCtx, projectId))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  // Validate request body
  const body = await req.json().catch(() => ({}))
  const parsed = generateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { diagramType, scope, repoSlug, branch } = parsed.data

  // Load project context from DB
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      threatModels: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          systemDescription: true,
          techStack: true,
          dataClassification: true,
          authMechanisms: true,
          deploymentModel: true,
          networkTopology: true,
        },
      },
    },
  })

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 })

  // Check Bitbucket is configured
  const bbSettings = await getBitbucketSettings()
  if (!bbSettings) {
    return NextResponse.json(
      {
        error: "Bitbucket not configured.",
        detail: "Go to Dashboard → Integrations and add your Bitbucket workspace, username, and App Password before generating diagrams.",
        code: "BITBUCKET_NOT_CONFIGURED",
      },
      { status: 404 }
    )
  }

  // Deep scan the repository — this is the primary input for accurate diagrams
  let codeContext = ""
  let contextFilesRead: string[] = []
  try {
    const scanResult = await scanRepository(bbSettings, repoSlug, branch, true)
    codeContext = scanResult.codeContext ?? ""
    contextFilesRead = scanResult.contextFilesRead ?? []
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
      { error: "Repository scan returned no readable files. Check the repo slug and branch, and ensure the repo contains source files." },
      { status: 422 }
    )
  }

  // Build the latest threat model's context for the prompt
  const latestTm = project.threatModels[0]
  const systemDescription = latestTm?.systemDescription ?? ""
  const techStack = (latestTm?.techStack as string[]) ?? []
  const dataClassification = (latestTm?.dataClassification as string[]) ?? []
  const authMechanisms = (latestTm?.authMechanisms as string[] | null) ?? []
  const deploymentModel = (latestTm?.deploymentModel as Record<string, string>) ?? {}
  const networkTopology = (latestTm?.networkTopology as NetworkTopology | null) ?? undefined

  // Run AI generation
  let diagramResult
  try {
    diagramResult = await runDiagramGeneration({
      diagramType: diagramType as DiagramType,
      scope,
      systemDescription,
      techStack,
      dataClassification,
      authMechanisms,
      deploymentModel,
      networkTopology,
      codeContext,
    })
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Generation failed"
    return NextResponse.json({ error: `AI generation failed: ${msg}` }, { status: 500 })
  }

  // Persist to DB
  const saved = await prisma.projectDiagram.create({
    data: {
      id: crypto.randomUUID(),
      projectId,
      scope,
      diagramType,
      title: diagramResult.title,
      mermaidCode: diagramResult.mermaidCode,
      notes: diagramResult.notes,
      repoSlug,
      branch,
      createdById: token.id as string,
    },
    include: {
      createdBy: { select: { name: true, email: true } },
    },
  })

  return NextResponse.json({
    diagram: saved,
    contextFilesRead,
    provider: diagramResult.provider,
  })
}
