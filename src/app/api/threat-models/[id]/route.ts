import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, canAccessProject } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// DELETE /api/threat-models/:id
// Allowed: the user who created the threat model OR an ADMIN.
// Deletion cascades to Threat and Comment records via Prisma schema.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  const threatModel = await prisma.threatModel.findUnique({
    where: { id },
    select: { id: true, createdById: true, projectId: true },
  })

  if (!threatModel || !(await canAccessProject(authCtx, threatModel.projectId))) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }

  const isCreator = authCtx.id === threatModel.createdById
  if (!isCreator && !isAdmin(authCtx.globalRole)) {
    return NextResponse.json(
      { error: "Access denied: only the creator or an admin can delete a threat model" },
      { status: 403 }
    )
  }

  await prisma.threatModel.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
