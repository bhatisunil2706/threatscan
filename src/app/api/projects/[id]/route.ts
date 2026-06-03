import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

// GET /api/projects/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params

  const project = await prisma.project.findFirst({
    where: {
      id,
      OR: [
        { creatorId: token.id as string },
        { ownerId: token.id as string },
      ],
    },
    include: {
      creator: { select: { name: true, email: true } },
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { watchers: true } },
      threatModels: {
        include: {
          threats: {
            include: { assignee: { select: { id: true, name: true, email: true } } },
            orderBy: [{ riskLevel: "asc" }, { createdAt: "desc" }],
          },
          _count: { select: { comments: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  })

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  return NextResponse.json({ project })
}

const updateProjectSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().min(10).max(2000).optional(),
  status: z
    .enum(["DRAFT", "IN_REVIEW", "APPROVED", "ARCHIVED"])
    .optional(),
  businessCriticality: z.string().optional(),
  tags: z.array(z.string()).optional(),
  ownerId: z.string().optional(),
})

// PATCH /api/projects/[id]
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }

  const { id } = await params
  const body = await req.json()
  const parsed = updateProjectSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    )
  }

  const project = await prisma.project.findFirst({
    where: { id, OR: [{ creatorId: authCtx.id }, { ownerId: authCtx.id }] },
  })

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const updated = await prisma.project.update({
    where: { id },
    data: parsed.data,
  })

  return NextResponse.json({ project: updated })
}

// DELETE /api/projects/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }

  const { id } = await params

  const project = await prisma.project.findFirst({
    where: { id, OR: [{ creatorId: authCtx.id }, { ownerId: authCtx.id }] },
  })

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  await prisma.project.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
