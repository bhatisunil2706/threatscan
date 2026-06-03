import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isReadOnly, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

const createProjectSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().min(10).max(2000),
  businessCriticality: z.string().optional(),
  tags: z.array(z.string()).optional(),
})

// GET /api/projects
export async function GET(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const user = await prisma.user.findUnique({
    where: { id: token.id as string },
    select: { id: true, globalRole: true, scope: true },
  })

  const whereClause = (isAdmin(user?.globalRole ?? "") || user?.globalRole === "POLICY_MANAGER")
    ? {}
    : projectScopeFilter(token.id as string, user?.scope ?? "ENTIRE_ORG")

  const projects = await prisma.project.findMany({
    where: whereClause,
    include: {
      _count: { select: { threatModels: true, watchers: true } },
      creator: { select: { name: true, email: true } },
      owner: { select: { id: true, name: true, email: true } },
      threatModels: {
        select: {
          id: true,
          analysisStatus: true,
          threats: { select: { riskLevel: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { updatedAt: "desc" },
  })

  return NextResponse.json({ projects })
}

// POST /api/projects
export async function POST(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }

  const body = await req.json()
  const parsed = createProjectSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const project = await prisma.project.create({
    data: {
      ...parsed.data,
      creatorId: authCtx.id,
      ownerId: authCtx.id,
    },
  })

  return NextResponse.json({ project }, { status: 201 })
}
