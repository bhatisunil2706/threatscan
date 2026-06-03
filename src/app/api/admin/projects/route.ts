import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canManageUsers } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/admin/projects — minimal project list for the invite scope picker
export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canManageUsers(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const projects = await prisma.project.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  })

  return NextResponse.json({ projects })
}
