import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

/** Verifies caller can see the project. Returns project or null. */
async function getAccessibleProject(id: string, authCtx: { id: string; globalRole: string; scope: string }) {
  if (isAdmin(authCtx.globalRole) || authCtx.globalRole === "POLICY_MANAGER") {
    return prisma.project.findUnique({ where: { id } })
  }
  const scopeFilter = projectScopeFilter(authCtx.id, authCtx.scope)
  return prisma.project.findFirst({ where: { id, ...scopeFilter } })
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const project = await getAccessibleProject(id, authCtx)
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 })

  const [watcher, watcherCount] = await Promise.all([
    prisma.projectWatcher.findUnique({
      where: { userId_projectId: { userId: token.id as string, projectId: id } },
    }),
    prisma.projectWatcher.count({ where: { projectId: id } }),
  ])

  return NextResponse.json({ watching: !!watcher, watcherCount })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const userId = token.id as string

  const project = await getAccessibleProject(id, authCtx)
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 })

  const existing = await prisma.projectWatcher.findUnique({
    where: { userId_projectId: { userId, projectId: id } },
  })

  if (existing) {
    await prisma.projectWatcher.delete({
      where: { userId_projectId: { userId, projectId: id } },
    })
    const watcherCount = await prisma.projectWatcher.count({ where: { projectId: id } })
    return NextResponse.json({ watching: false, watcherCount })
  } else {
    await prisma.projectWatcher.create({ data: { userId, projectId: id } })
    const watcherCount = await prisma.projectWatcher.count({ where: { projectId: id } })
    return NextResponse.json({ watching: true, watcherCount })
  }
}
