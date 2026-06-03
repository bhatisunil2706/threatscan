import { NextRequest, NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, canManagePolicy } from "@/lib/auth/rbac"
import { z } from "zod"
import { validateJiraUrl, validateSlackWebhookUrl } from "@/lib/security/ssrf"

const jiraSettingsSchema = z.object({
  jiraUrl:    z.string().url().max(500),
  projectKey: z.string().min(1).max(20),
  email:      z.string().email().max(200),
  apiToken:   z.string().min(1).max(500),
})

const slackSettingsSchema = z.object({
  webhookUrl: z.string().url().max(500),
})

function validateSettings(type: string, settings: unknown) {
  if (type === "JIRA") {
    const parsed = jiraSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    const ssrf = validateJiraUrl(parsed.data.jiraUrl)
    if (!ssrf.ok) return { ok: false as const, error: `Invalid Jira URL: ${ssrf.reason}` }
    return { ok: true as const, data: parsed.data }
  }
  if (type === "SLACK") {
    const parsed = slackSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    const ssrf = validateSlackWebhookUrl(parsed.data.webhookUrl)
    if (!ssrf.ok) return { ok: false as const, error: `Invalid Slack webhook URL: ${ssrf.reason}` }
    return { ok: true as const, data: parsed.data }
  }
  return { ok: false as const, error: "Unsupported integration type" }
}

function maskSettings(type: string, settings: Record<string, string>): Record<string, string> {
  if (type === "JIRA") {
    return { ...settings, apiToken: settings.apiToken ? "••••••••" : "" }
  }
  return settings
}

/** Check caller has access to the project (owner / creator / admin / policy manager) */
async function canAccessProject(userId: string, globalRole: string, projectId: string): Promise<boolean> {
  if (isAdmin(globalRole) || canManagePolicy(globalRole)) return true
  const project = await prisma.project.findFirst({
    where: { id: projectId, OR: [{ creatorId: userId }, { ownerId: userId }] },
  })
  return !!project
}

// GET /api/projects/[id]/integrations — list integrations for a project
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!(await canAccessProject(authCtx.id, authCtx.globalRole, id))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const integrations = await prisma.integration.findMany({ where: { projectId: id } })
  // Mask API tokens in responses
  const masked = integrations.map((i) => ({
    ...i,
    settings: maskSettings(i.type, i.settings as Record<string, string>),
  }))
  return NextResponse.json({ integrations: masked })
}

// POST /api/projects/[id]/integrations — create or upsert an integration
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!(await canAccessProject(authCtx.id, authCtx.globalRole, id))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const body = await req.json()
  const { type, enabled = true, settings = {} } = body
  if (!type) return NextResponse.json({ error: "type is required" }, { status: 400 })

  const validation = validateSettings(type, settings)
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 })

  const existing = await prisma.integration.findFirst({ where: { projectId: id, type } })
  let integration
  if (existing) {
    integration = await prisma.integration.update({
      where: { id: existing.id },
      data: { enabled, settings: validation.data, updatedAt: new Date() },
    })
  } else {
    integration = await prisma.integration.create({
      data: { projectId: id, type, enabled, settings: validation.data },
    })
  }
  return NextResponse.json({ integration })
}

// PATCH /api/projects/[id]/integrations — toggle enabled
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!(await canAccessProject(authCtx.id, authCtx.globalRole, id))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const body = await req.json()
  const { type, enabled, settings } = body
  if (!type) return NextResponse.json({ error: "type is required" }, { status: 400 })

  const existing = await prisma.integration.findFirst({ where: { projectId: id, type } })
  if (!existing) return NextResponse.json({ error: "Integration not found" }, { status: 404 })

  // If settings are being updated, re-validate them
  let validatedSettings: Record<string, unknown> | undefined
  if (settings !== undefined) {
    const validation = validateSettings(type, settings)
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 })
    validatedSettings = validation.data
  }

  const integration = await prisma.integration.update({
    where: { id: existing.id },
    data: {
      ...(enabled !== undefined && { enabled }),
      ...(validatedSettings !== undefined && { settings: validatedSettings as Prisma.InputJsonValue }),
      updatedAt: new Date(),
    },
  })
  return NextResponse.json({ integration })
}

// DELETE /api/projects/[id]/integrations?type=JIRA
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  if (!(await canAccessProject(authCtx.id, authCtx.globalRole, id))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  const type = req.nextUrl.searchParams.get("type")
  if (!type) return NextResponse.json({ error: "type is required" }, { status: 400 })

  await prisma.integration.deleteMany({ where: { projectId: id, type: type as "JIRA" | "SLACK" } })
  return NextResponse.json({ ok: true })
}
