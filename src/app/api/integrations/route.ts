import { NextRequest, NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin } from "@/lib/auth/rbac"
import { z } from "zod"
import { validateJiraUrl, validateSafeUrl, validateSlackWebhookUrl } from "@/lib/security/ssrf"

export const dynamic = "force-dynamic"

const jiraSettingsSchema = z.object({
  jiraUrl:    z.string().url().max(500),
  projectKey: z.string().min(1).max(20),
  email:      z.string().email().max(200),
  apiToken:   z.string().min(1).max(500),
})

const slackSettingsSchema = z.object({
  webhookUrl: z.string().url().max(500),
})

const aiProviderSettingsSchema = z.object({
  provider: z.enum(["openai", "anthropic", "github-copilot"]),
  apiKey:   z.string().min(1).max(500),
  model:    z.string().max(100).optional(),
})

const ssoSettingsSchema = z.object({
  provider:     z.enum(["google", "okta", "azure-ad", "oidc"]),
  clientId:     z.string().min(1).max(500),
  clientSecret: z.string().min(1).max(500),
  issuerUrl:    z.string().url().max(500).optional(),
  tenantId:     z.string().max(200).optional(),
})

const bitbucketSettingsSchema = z.object({
  workspace:   z.string().min(1).max(200),
  username:    z.string().min(1).max(200),
  appPassword: z.string().min(1).max(500),
})

const githubSettingsSchema = z.object({
  token:         z.string().min(1).max(500),
  apiBase:       z.string().url().max(300).optional().or(z.literal("")),   // GitHub Enterprise Server: https://host/api/v3
  org:           z.string().max(100).regex(/^[A-Za-z0-9-]*$/).optional(),
  webhookSecret: z.string().max(200).optional(),
})

const gitlabSettingsSchema = z.object({
  token:         z.string().min(1).max(500),
  baseUrl:       z.string().url().max(300).optional().or(z.literal("")),   // self-managed: https://gitlab.example.com
  group:         z.string().max(200).regex(/^[A-Za-z0-9_./-]*$/).optional(),
  webhookSecret: z.string().max(200).optional(),
})

/** Fields that hold secrets, per integration type. GET masks them; POST keeps the stored value when it receives the mask. */
const SECRET_FIELDS: Record<string, string[]> = {
  JIRA: ["apiToken"],
  AI_PROVIDER: ["apiKey"],
  SSO: ["clientSecret"],
  BITBUCKET: ["appPassword"],
  GITHUB: ["token", "webhookSecret"],
  GITLAB: ["token", "webhookSecret"],
}
const MASK = "••••••••"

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
  if (type === "AI_PROVIDER") {
    const parsed = aiProviderSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    return { ok: true as const, data: parsed.data }
  }
  if (type === "SSO") {
    const parsed = ssoSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    return { ok: true as const, data: parsed.data }
  }
  if (type === "BITBUCKET") {
    const parsed = bitbucketSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    return { ok: true as const, data: parsed.data }
  }
  if (type === "GITHUB" || type === "GITLAB") {
    const parsed = (type === "GITHUB" ? githubSettingsSchema : gitlabSettingsSchema).safeParse(settings)
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
    const url = "apiBase" in parsed.data ? parsed.data.apiBase : "baseUrl" in parsed.data ? parsed.data.baseUrl : ""
    if (url) {
      const ssrf = validateSafeUrl(url, { requireHttps: true })
      if (!ssrf.ok) return { ok: false as const, error: `Invalid URL: ${ssrf.reason}` }
    }
    return { ok: true as const, data: parsed.data }
  }
  return { ok: false as const, error: "Unsupported integration type" }
}

/** Mask sensitive credential fields in GET responses */
function maskSettings(type: string, settings: Record<string, string>): Record<string, string> {
  if (type === "GITHUB" || type === "GITLAB") {
    const out = { ...settings }
    for (const f of SECRET_FIELDS[type]) if (out[f]) out[f] = MASK
    return out
  }
  if (type === "JIRA") {
    return { ...settings, apiToken: settings.apiToken ? "••••••••" : "" }
  }
  if (type === "AI_PROVIDER") {
    return { ...settings, apiKey: settings.apiKey ? "••••••••" : "" }
  }
  if (type === "SSO") {
    return { ...settings, clientSecret: settings.clientSecret ? "••••••••" : "" }
  }
  if (type === "BITBUCKET") {
    return { ...settings, appPassword: settings.appPassword ? "••••••••" : "" }
  }
  return settings
}

// GET /api/integrations — list global (org-wide) integrations
export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdmin(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const integrations = await prisma.integration.findMany({ where: { projectId: null } })
  const masked = integrations.map((i) => ({
    ...i,
    settings: maskSettings(i.type, i.settings as Record<string, string>),
  }))
  return NextResponse.json({ integrations: masked })
}

// POST /api/integrations — upsert a global integration
export async function POST(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdmin(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const body = await req.json()
  const { type, enabled = true, settings = {} } = body
  if (!type) return NextResponse.json({ error: "type is required" }, { status: 400 })

  const existing = await prisma.integration.findFirst({ where: { projectId: null, type } })

  // A masked secret sent back unchanged means "keep the stored one"
  const incoming = { ...(settings as Record<string, unknown>) }
  const stored = (existing?.settings ?? {}) as Record<string, unknown>
  for (const f of SECRET_FIELDS[type] ?? []) {
    if (incoming[f] === MASK) incoming[f] = stored[f]
  }

  const validation = validateSettings(type, incoming)
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 })

  let integration
  if (existing) {
    integration = await prisma.integration.update({
      where: { id: existing.id },
      data: { enabled, settings: validation.data as Prisma.InputJsonValue, updatedAt: new Date() },
    })
  } else {
    integration = await prisma.integration.create({
      data: { projectId: null, type, enabled, settings: validation.data as Prisma.InputJsonValue },
    })
  }

  return NextResponse.json({ integration })
}

// PATCH /api/integrations — toggle enabled
export async function PATCH(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdmin(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const body = await req.json()
  const { type, enabled } = body
  if (!type) return NextResponse.json({ error: "type is required" }, { status: 400 })

  const existing = await prisma.integration.findFirst({ where: { projectId: null, type } })
  if (!existing) return NextResponse.json({ error: "Integration not found" }, { status: 404 })

  const integration = await prisma.integration.update({
    where: { id: existing.id },
    data: { enabled, updatedAt: new Date() },
  })

  return NextResponse.json({ integration })
}
