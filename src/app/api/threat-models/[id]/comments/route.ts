import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const commentSchema = z.object({
  content: z.string().min(1).max(2000),
})

/** Returns the threat model only if the caller is allowed to see its project. */
async function getThreatModelForCaller(id: string, authCtx: { id: string; globalRole: string; scope: string }) {
  if (isAdmin(authCtx.globalRole) || authCtx.globalRole === "POLICY_MANAGER") {
    return prisma.threatModel.findUnique({ where: { id } })
  }
  const scopeFilter = projectScopeFilter(authCtx.id, authCtx.scope)
  return prisma.threatModel.findFirst({ where: { id, project: scopeFilter } })
}

// GET /api/threat-models/[id]/comments
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const threatModel = await getThreatModelForCaller(id, authCtx)
  if (!threatModel) return NextResponse.json({ error: "Threat model not found" }, { status: 404 })

  const comments = await prisma.comment.findMany({
    where: { threatModelId: id },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  })

  return NextResponse.json({ comments })
}

// POST /api/threat-models/[id]/comments
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const threatModel = await getThreatModelForCaller(id, authCtx)
  if (!threatModel) return NextResponse.json({ error: "Threat model not found" }, { status: 404 })

  const body = await req.json()
  const parsed = commentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const comment = await prisma.comment.create({
    data: {
      content: parsed.data.content,
      userId: token.id as string,
      threatModelId: id,
    },
    include: { user: { select: { id: true, name: true, email: true } } },
  })

  return NextResponse.json({ comment }, { status: 201 })
}
