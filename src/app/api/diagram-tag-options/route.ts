import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/diagram-tag-options
// Returns a lightweight list of projects with their threat models for the tag dropdown.
// Used by the Diagram Generator page when tagging a diagram to a threat model.

export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const whereClause =
    isAdmin(authCtx.globalRole) || authCtx.globalRole === "POLICY_MANAGER"
      ? {}
      : projectScopeFilter(authCtx.id, authCtx.scope ?? "USERS_PROJECTS")

  const projects = await prisma.project.findMany({
    where: whereClause,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      threatModels: {
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, version: true },
      },
    },
  })

  return NextResponse.json({ projects })
}
