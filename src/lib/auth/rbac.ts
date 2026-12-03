import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import type { NextRequest } from "next/server"

// ─── Role definitions ─────────────────────────────────────────────────────────

export const ROLE_LABELS: Record<string, string> = {
  ADMIN:             "Admin",
  DEVELOPER:         "Developer",
  SECURITY_CHAMPION: "Security Champion",
  POLICY_MANAGER:    "Policy Manager",
  READONLY:          "Read Only",
}

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  ADMIN:
    "Has full visibility and management capabilities including user management",
  DEVELOPER:
    "Can view projects and threats, update mitigation status, add comments and manual threats",
  SECURITY_CHAMPION:
    "Can view projects and perform all threat-related actions including re-running analysis and changing severity",
  POLICY_MANAGER:
    "Has full visibility and management capabilities for projects, threats, compliance settings and exports",
  READONLY:
    "Has read-only access to all pages; cannot perform any write actions",
}

// Role hierarchy: higher index = more permissions
const ROLE_LEVEL: Record<string, number> = {
  READONLY:          0,
  DEVELOPER:         1,
  SECURITY_CHAMPION: 2,
  POLICY_MANAGER:    3,
  ADMIN:             4,
}

export function roleLevel(role: string): number {
  return ROLE_LEVEL[role] ?? 0
}

export function hasRole(userRole: string, required: string): boolean {
  return roleLevel(userRole) >= roleLevel(required)
}

// ─── Scope definitions ────────────────────────────────────────────────────────

export const SCOPE_LABELS: Record<string, string> = {
  ENTIRE_ORG:     "Entire organization",
  USERS_PROJECTS: "User's projects only",
  CUSTOM:         "Custom",
}

export const SCOPE_DESCRIPTIONS: Record<string, string> = {
  ENTIRE_ORG:     "All applications and issues in the organization",
  USERS_PROJECTS: "Applications and issues for which the user is the project owner or team member",
  CUSTOM:         "Applications and issues with the specific projects selected below",
}

// ─── Auth context ─────────────────────────────────────────────────────────────

export type AuthContext = {
  id: string
  globalRole: string
  scope: string
}

export async function getAuthContext(req: NextRequest): Promise<AuthContext | null> {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return null
  const user = await prisma.user.findUnique({
    where: { id: token.id as string },
    select: { id: true, globalRole: true, scope: true },
  })
  if (!user) return null
  return { id: user.id, globalRole: user.globalRole, scope: user.scope }
}

// ─── Permission helpers ───────────────────────────────────────────────────────

/** Cannot write anything */
export function isReadOnly(globalRole: string): boolean {
  return globalRole === "READONLY"
}

/** Full admin access */
export function isAdmin(globalRole: string): boolean {
  return globalRole === "ADMIN"
}

/** Can re-run analysis, change risk levels (Security Champion and above) */
export function canRunAnalysis(globalRole: string): boolean {
  return hasRole(globalRole, "SECURITY_CHAMPION")
}

/** Can manage compliance, policy settings (Policy Manager and above) */
export function canManagePolicy(globalRole: string): boolean {
  return hasRole(globalRole, "POLICY_MANAGER")
}

/** Can manage users / invite / change roles (Admin only) */
export function canManageUsers(globalRole: string): boolean {
  return globalRole === "ADMIN"
}

// ─── Scope-aware project WHERE clause ────────────────────────────────────────
// Returns a Prisma `where` fragment that limits project visibility based on
// the user's scope setting.

export function projectScopeFilter(userId: string, scope: string) {
  if (scope === "ENTIRE_ORG") {
    // No restriction — see all projects
    return {}
  }
  if (scope === "USERS_PROJECTS") {
    return {
      OR: [
        { creatorId: userId },
        { ownerId: userId },
      ],
    }
  }
  if (scope === "CUSTOM") {
    return {
      OR: [
        { creatorId: userId },
        { customAccess: { some: { userId } } },
      ],
    }
  }
  // Fallback — own projects only
  return { creatorId: userId }
}

// ─── Single-project access check ─────────────────────────────────────────────
// Use in every route that takes a project id (directly or via a child record).
// Admins can reach any existing project; everyone else is limited by scope.

export async function canAccessProject(
  ctx: AuthContext,
  projectId: string | null | undefined
): Promise<boolean> {
  if (!projectId) return false
  const where = isAdmin(ctx.globalRole)
    ? { id: projectId }
    : { id: projectId, ...projectScopeFilter(ctx.id, ctx.scope) }
  const project = await prisma.project.findFirst({ where, select: { id: true } })
  return project !== null
}

/** Project id for a threat model, or null if it doesn't exist. */
export async function projectIdForThreatModel(threatModelId: string): Promise<string | null> {
  const tm = await prisma.threatModel.findUnique({
    where: { id: threatModelId },
    select: { projectId: true },
  })
  return tm?.projectId ?? null
}
