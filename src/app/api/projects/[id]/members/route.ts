import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/projects/[id]/members — returns users relevant to this project for assignee picker.
// ADMIN / POLICY_MANAGER: see all org users.
// Others: project creator/owner + users with explicit project access + users with assigned threats
//         in this project's threat models.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  // Verify caller can see this project
  const project = await prisma.project.findFirst({
    where: {
      id,
      OR: [
        { creatorId: authCtx.id },
        { ownerId: authCtx.id },
        { customAccess: { some: { userId: authCtx.id } } },
        // Admins / Policy Managers bypassed below
      ],
    },
  })

  const privileged = isAdmin(authCtx.globalRole) || authCtx.globalRole === "POLICY_MANAGER"
  if (!project && !privileged) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  // Privileged users: return full org directory
  if (privileged) {
    const members = await prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    })
    return NextResponse.json({ members })
  }

  // Non-privileged: return only users relevant to this project
  // 1. Creator and owner of the project
  // 2. Users with explicit custom access
  // 3. Users currently assigned to threats within this project
  const [projectFull, assignedUsers] = await Promise.all([
    prisma.project.findUnique({
      where: { id },
      include: {
        creator: { select: { id: true, name: true, email: true } },
        owner: { select: { id: true, name: true, email: true } },
        customAccess: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    }),
    prisma.user.findMany({
      where: {
        assignedThreats: {
          some: { threatModel: { projectId: id } },
        },
      },
      select: { id: true, name: true, email: true },
    }),
  ])

  const seen = new Set<string>()
  const members: { id: string; name: string | null; email: string }[] = []

  const add = (u: { id: string; name: string | null; email: string } | null | undefined) => {
    if (u && !seen.has(u.id)) {
      seen.add(u.id)
      members.push(u)
    }
  }

  if (projectFull) {
    add(projectFull.creator)
    add(projectFull.owner)
    projectFull.customAccess.forEach((a) => add(a.user))
  }
  assignedUsers.forEach(add)

  members.sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email))

  return NextResponse.json({ members })
}
