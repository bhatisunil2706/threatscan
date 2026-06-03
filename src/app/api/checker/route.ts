import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { runCheckerAI } from "@/lib/ai/checker"
import { getAuthContext, isReadOnly, isAdmin, projectScopeFilter } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

const bodySchema = z.object({
  featureName: z.string().min(1),
  description: z.string().min(10),
  signals: z.array(z.string()).default([]),
  projectId: z.string().optional(),
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns true if the user (by role+scope) can access the given projectId */
async function userCanAccessProject(userId: string, globalRole: string, scope: string, projectId: string): Promise<boolean> {
  if (isAdmin(globalRole) || globalRole === "POLICY_MANAGER") return true
  const scopeFilter = projectScopeFilter(userId, scope)
  const project = await prisma.project.findFirst({
    where: { id: projectId, ...scopeFilter },
    select: { id: true },
  })
  return project !== null
}

// ─── POST /api/checker — run AI verdict + persist result ──────────────────────

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const rl = rateLimit(`checker:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const auth = await getAuthContext(req)
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // READONLY users cannot run checks (consistent with all other write operations)
  if (isReadOnly(auth.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account cannot run TM checks" }, { status: 403 })
  }

  const body = await req.json()
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 })
  }

  const { featureName, description, signals, projectId } = parsed.data

  // If linking to a project, verify the caller can actually access it
  if (projectId) {
    const canAccess = await userCanAccessProject(auth.id, auth.globalRole, auth.scope, projectId)
    if (!canAccess) {
      return NextResponse.json({ error: "Project not found or access denied" }, { status: 404 })
    }
  }

  let result
  try {
    result = await runCheckerAI({ featureName, description, signals })
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI call failed"
    return NextResponse.json({ error: message }, { status: 500 })
  }

  const record = await prisma.tmCheck.create({
    data: {
      featureName,
      description,
      signals,
      verdict: result.verdict,
      reasons: result.reasons,
      riskSignals: result.riskSignals,
      suggestedCategories: result.suggestedCategories,
      userId: auth.id,
      projectId: projectId ?? null,
    },
  })

  return NextResponse.json({ check: record })
}

// ─── GET /api/checker?projectId=xxx — list past checks ───────────────────────
//
// Access rules:
//   ADMIN / POLICY_MANAGER  → see everything (no filter)
//   Others with projectId   → only if they can access that project
//   Others without projectId→ own checks + checks for projects they can access

export async function GET(req: NextRequest) {
  const auth = await getAuthContext(req)
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get("projectId")

  const isPrivileged = isAdmin(auth.globalRole) || auth.globalRole === "POLICY_MANAGER"

  // ── Case 1: scoped to a specific project ──
  if (projectId) {
    if (!isPrivileged) {
      const canAccess = await userCanAccessProject(auth.id, auth.globalRole, auth.scope, projectId)
      if (!canAccess) {
        return NextResponse.json({ error: "Project not found or access denied" }, { status: 404 })
      }
    }

    const checks = await prisma.tmCheck.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { name: true, email: true } } },
    })
    return NextResponse.json({ checks })
  }

  // ── Case 2: global history (no projectId filter) ──

  // Admins and Policy Managers see everything
  if (isPrivileged) {
    const checks = await prisma.tmCheck.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { name: true, email: true } } },
    })
    return NextResponse.json({ checks })
  }

  // Everyone else: own checks + checks for projects they can access
  // Step 1 — find all project IDs accessible to this user
  const scopeFilter = projectScopeFilter(auth.id, auth.scope)
  const accessibleProjects = await prisma.project.findMany({
    where: scopeFilter,
    select: { id: true },
  })
  const accessibleProjectIds = accessibleProjects.map((p) => p.id)

  // Step 2 — return checks where userId = me OR projectId in accessible set
  const checks = await prisma.tmCheck.findMany({
    where: {
      OR: [
        { userId: auth.id },
        ...(accessibleProjectIds.length > 0
          ? [{ projectId: { in: accessibleProjectIds } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { name: true, email: true } } },
  })

  return NextResponse.json({ checks })
}
