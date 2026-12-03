import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canRunAnalysis, isAdmin, canAccessProject } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// DELETE /api/projects/:id/diagrams/:diagramId
// Allowed: Security Champion and above, or Admin.

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; diagramId: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  if (!canRunAnalysis(authCtx.globalRole) && !isAdmin(authCtx.globalRole)) {
    return NextResponse.json(
      { error: "Access denied: Security Champion role or above required." },
      { status: 403 }
    )
  }

  const { id: projectId, diagramId } = await params
  if (!(await canAccessProject(authCtx, projectId))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const diagram = await prisma.projectDiagram.findUnique({
    where: { id: diagramId },
    select: { id: true, projectId: true },
  })

  if (!diagram) return NextResponse.json({ error: "Diagram not found" }, { status: 404 })
  if (diagram.projectId !== projectId) return NextResponse.json({ error: "Not found" }, { status: 404 })

  await prisma.projectDiagram.delete({ where: { id: diagramId } })

  return NextResponse.json({ success: true })
}
