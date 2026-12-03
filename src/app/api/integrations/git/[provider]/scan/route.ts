import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import { rateLimit } from "@/lib/rate-limit"
import { scanRepositoryWith } from "@/lib/integrations/bitbucket"
import { GIT_PROVIDERS, getReader, isValidRepoId, type GitProviderKind } from "@/lib/integrations/git-providers"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const schema = z.object({
  repo: z.string().min(1).max(200),
  branch: z.string().min(1).max(200).default("main"),
  deepScan: z.boolean().optional().default(false),
})

// POST /api/integrations/git/:provider/scan — detect tech stack, services and connections
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only users cannot access repositories." }, { status: 403 })
  }
  const rl = rateLimit(`git-scan:${authCtx.id}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })

  const { provider } = await params
  if (!GIT_PROVIDERS.includes(provider as GitProviderKind)) {
    return NextResponse.json({ error: "Unknown provider" }, { status: 404 })
  }
  const body = schema.safeParse(await req.json().catch(() => ({})))
  if (!body.success) return NextResponse.json({ error: body.error.issues[0].message }, { status: 400 })
  if (!isValidRepoId(provider as GitProviderKind, body.data.repo)) {
    return NextResponse.json({ error: "Invalid repository identifier" }, { status: 400 })
  }

  try {
    const reader = await getReader(provider as GitProviderKind, body.data.repo, body.data.branch)
    const scan = await scanRepositoryWith(reader, body.data.deepScan)
    return NextResponse.json({ scan })
  } catch (err) {
    const msg = (err as Error).message ?? "Scan failed"
    return NextResponse.json({ error: `Repository scan failed: ${msg.slice(0, 300)}` }, { status: /not configured/.test(msg) ? 404 : 500 })
  }
}
