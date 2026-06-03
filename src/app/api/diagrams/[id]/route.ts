import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canRunAnalysis } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// PATCH /api/diagrams/:id — update the threat model tag
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const diagram = await prisma.diagram.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  })
  if (!diagram) return NextResponse.json({ error: "Diagram not found" }, { status: 404 })

  const isOwner = authCtx.id === diagram.createdById
  if (!isOwner && !canRunAnalysis(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 })
  }

  const body = await req.json()
  // threatModelId: string | null — null removes the tag
  const threatModelId: string | null = body.threatModelId ?? null

  const updated = await prisma.diagram.update({
    where: { id },
    data: { threatModelId },
    select: {
      id: true,
      threatModelId: true,
      threatModel: {
        select: {
          id: true,
          name: true,
          project: { select: { id: true, name: true } },
        },
      },
    },
  })

  return NextResponse.json({ diagram: updated })
}

// DELETE /api/diagrams/:id
// Allowed: the diagram creator, or Security Champion and above.

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const diagram = await prisma.diagram.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  })

  if (!diagram) return NextResponse.json({ error: "Diagram not found" }, { status: 404 })

  const isOwner = authCtx.id === diagram.createdById
  if (!isOwner && !canRunAnalysis(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 })
  }

  await prisma.diagram.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
