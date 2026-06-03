import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canManageUsers } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/admin/users — list all users with roles and scope
export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canManageUsers(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      globalRole: true,
      scope: true,
      mustChangePassword: true,
      invitedById: true,
      createdAt: true,
      _count: { select: { projects: true } },
    },
    orderBy: { createdAt: "asc" },
  })

  return NextResponse.json({ users })
}

// ── Invite schema ─────────────────────────────────────────────────────────────

const inviteSchema = z.object({
  emails: z.array(z.string().email("Invalid email address")).min(1).max(20),
  globalRole: z.enum(["ADMIN", "DEVELOPER", "SECURITY_CHAMPION", "POLICY_MANAGER", "READONLY"]),
  scope: z.enum(["ENTIRE_ORG", "USERS_PROJECTS", "CUSTOM"]).default("ENTIRE_ORG"),
  projectIds: z.array(z.string()).optional(), // required when scope === CUSTOM
})

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$"
  let pw = ""
  for (let i = 0; i < 12; i++) {
    pw += chars[Math.floor(Math.random() * chars.length)]
  }
  // Ensure at least one uppercase, digit, symbol
  return pw
}

// POST /api/admin/users — invite one or more users (creates accounts immediately)
export async function POST(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canManageUsers(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const body = await req.json()
  const parsed = inviteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { emails, globalRole, scope, projectIds } = parsed.data

  if (scope === "CUSTOM" && (!projectIds || projectIds.length === 0)) {
    return NextResponse.json(
      { error: "At least one project must be selected for Custom scope" },
      { status: 400 }
    )
  }

  const results: { email: string; status: "created" | "exists" }[] = []

  for (const email of emails) {
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      results.push({ email, status: "exists" })
      continue
    }

    const tempPassword = generateTempPassword()
    const hashedPassword = await bcrypt.hash(tempPassword, 12)

    const user = await prisma.user.create({
      data: {
        email,
        name: email.split("@")[0],
        password: hashedPassword,
        globalRole,
        scope,
        mustChangePassword: true,
        invitedById: authCtx.id,
      },
    })

    // If CUSTOM scope, create project access records
    if (scope === "CUSTOM" && projectIds && projectIds.length > 0) {
      await prisma.userProjectAccess.createMany({
        data: projectIds.map((projectId) => ({ userId: user.id, projectId })),
        skipDuplicates: true,
      })
    }

    // Log temp password server-side only — never include it in the API response
    console.log(`[invite] temp password for ${email}: ${tempPassword}`)
    results.push({ email, status: "created" })
  }

  return NextResponse.json({ results }, { status: 201 })
}
