import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canManageUsers } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const updateSchema = z.object({
  globalRole: z.enum(["ADMIN", "DEVELOPER", "SECURITY_CHAMPION", "POLICY_MANAGER", "READONLY"]).optional(),
  scope: z.enum(["ENTIRE_ORG", "USERS_PROJECTS", "CUSTOM"]).optional(),
  projectIds: z.array(z.string()).optional(), // used when scope === CUSTOM
})

// PATCH /api/admin/users/[id] — update role or scope
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canManageUsers(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const { id } = await params

  // Prevent removing the last admin
  if (req.method === "PATCH") {
    const body = await req.json()
    const parsed = updateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }

    if (parsed.data.globalRole && parsed.data.globalRole !== "ADMIN") {
      const adminCount = await prisma.user.count({ where: { globalRole: "ADMIN" } })
      const targetUser = await prisma.user.findUnique({ where: { id }, select: { globalRole: true } })
      if (targetUser?.globalRole === "ADMIN" && adminCount <= 1) {
        return NextResponse.json({ error: "Cannot remove the last admin" }, { status: 400 })
      }
    }

    const { projectIds, ...updateData } = parsed.data

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, email: true, name: true, globalRole: true, scope: true },
    })

    // If scope changed to CUSTOM, update project access
    if (parsed.data.scope === "CUSTOM" && projectIds !== undefined) {
      await prisma.userProjectAccess.deleteMany({ where: { userId: id } })
      if (projectIds.length > 0) {
        await prisma.userProjectAccess.createMany({
          data: projectIds.map((projectId) => ({ userId: id, projectId })),
          skipDuplicates: true,
        })
      }
    }

    // If scope changed away from CUSTOM, clean up access records
    if (parsed.data.scope && parsed.data.scope !== "CUSTOM") {
      await prisma.userProjectAccess.deleteMany({ where: { userId: id } })
    }

    return NextResponse.json({ user: updated })
  }

  return NextResponse.json({ error: "Method not allowed" }, { status: 405 })
}

// DELETE /api/admin/users/[id] — remove user
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canManageUsers(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const { id } = await params

  // Cannot delete yourself
  if (id === authCtx.id) {
    return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 })
  }

  // Cannot delete the last admin
  const targetUser = await prisma.user.findUnique({ where: { id }, select: { globalRole: true } })
  if (targetUser?.globalRole === "ADMIN") {
    const adminCount = await prisma.user.count({ where: { globalRole: "ADMIN" } })
    if (adminCount <= 1) {
      return NextResponse.json({ error: "Cannot delete the last admin" }, { status: 400 })
    }
  }

  await prisma.user.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
