import { NextResponse, after } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject, canRunAnalysis, isReadOnly } from "@/lib/auth/rbac"
import { GIT_PROVIDERS, isValidRepoId, type GitProviderKind } from "@/lib/integrations/git-providers"
import { checkDrift } from "@/lib/prcheck/drift"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

async function guard(req: NextRequest, projectId: string, write: boolean) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (!(await canAccessProject(authCtx, projectId))) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) }
  }
  if (write) {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { creatorId: true, ownerId: true } })
    const owner = project?.creatorId === authCtx.id || project?.ownerId === authCtx.id
    if (isReadOnly(authCtx.globalRole) || (!owner && !canRunAnalysis(authCtx.globalRole))) {
      return { error: NextResponse.json({ error: "Access denied: project owner or Security Champion and above" }, { status: 403 }) }
    }
  }
  return { authCtx }
}

// GET /api/projects/:id/repositories — linked repos with their latest PR checks
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, id, false)
  if ("error" in g) return g.error
  const repositories = await prisma.projectRepository.findMany({
    where: { projectId: id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, provider: true, repo: true, defaultBranch: true, threatModelId: true, prChecks: true,
      lastScannedAt: true, createdAt: true,
      threatModel: { select: { id: true, name: true, staleSince: true } },
      checks: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, prNumber: true, title: true, url: true, verdict: true, signals: true, commentUrl: true, createdAt: true } },
    },
  })
  return NextResponse.json({ repositories })
}

const linkSchema = z.object({
  provider: z.enum(GIT_PROVIDERS as [GitProviderKind, ...GitProviderKind[]]),
  repo: z.string().min(1).max(200),
  defaultBranch: z.string().min(1).max(200).default("main"),
  threatModelId: z.string().max(64).nullable().optional(),
  prChecks: z.boolean().optional(),
})

// POST /api/projects/:id/repositories — link (or update) a repository
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, id, true)
  if ("error" in g) return g.error
  const body = linkSchema.safeParse(await req.json().catch(() => ({})))
  if (!body.success) return NextResponse.json({ error: body.error.issues[0].message }, { status: 400 })
  const { provider, repo, defaultBranch, threatModelId, prChecks } = body.data
  if (!isValidRepoId(provider, repo)) return NextResponse.json({ error: "Invalid repository identifier" }, { status: 400 })
  if (threatModelId) {
    const tm = await prisma.threatModel.findUnique({ where: { id: threatModelId }, select: { projectId: true } })
    if (tm?.projectId !== id) return NextResponse.json({ error: "Threat model is not in this project" }, { status: 400 })
  }
  const saved = await prisma.projectRepository.upsert({
    where: { projectId_provider_repo: { projectId: id, provider, repo } },
    create: { projectId: id, provider, repo, defaultBranch, threatModelId: threatModelId ?? null, prChecks: prChecks ?? true, createdById: g.authCtx.id },
    update: { defaultBranch, threatModelId: threatModelId ?? null, ...(prChecks !== undefined ? { prChecks } : {}) },
  })
  // Take the first architecture snapshot in the background (baseline for drift)
  if (!saved.lastScan) {
    after(async () => {
      try {
        await checkDrift(saved.id)
      } catch (err) {
        console.error("[repositories] baseline scan failed:", (err as Error).message)
      }
    })
  }
  return NextResponse.json({ repository: saved }, { status: 201 })
}

// DELETE /api/projects/:id/repositories?repositoryId=…
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, id, true)
  if ("error" in g) return g.error
  const repositoryId = req.nextUrl.searchParams.get("repositoryId") ?? ""
  const r = await prisma.projectRepository.findUnique({ where: { id: repositoryId }, select: { projectId: true } })
  if (r?.projectId !== id) return NextResponse.json({ error: "Repository not found" }, { status: 404 })
  await prisma.projectRepository.delete({ where: { id: repositoryId } })
  return NextResponse.json({ ok: true })
}
