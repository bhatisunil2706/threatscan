import { NextResponse } from "next/server"
import { z } from "zod"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { getBitbucketSettings, scanRepository } from "@/lib/integrations/bitbucket"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const scanSchema = z.object({
  repoSlug: z.string().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Invalid repository slug"),
  branch: z.string().min(1).max(200).default("main"),
  deepScan: z.boolean().optional().default(false),
})

// POST /api/integrations/bitbucket/scan
// Fetches files from the specified repo and parses tech stack, services, etc.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const rl = rateLimit(`bitbucket-scan:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  // Uses the workspace-wide Bitbucket credentials, so read-only users are excluded
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only users cannot access Bitbucket." }, { status: 403 })
  }

  const settings = await getBitbucketSettings()
  if (!settings) {
    return NextResponse.json(
      { error: "Bitbucket integration not configured. Add it in Dashboard → Integrations." },
      { status: 404 }
    )
  }

  const body = await req.json().catch(() => ({}))
  const parsed = scanSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { repoSlug, branch, deepScan } = parsed.data

  try {
    const scan = await scanRepository(settings, repoSlug, branch, deepScan)
    return NextResponse.json({ scan })
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Scan failed"
    if (msg.includes("403") || msg.includes("401")) {
      return NextResponse.json(
        { error: "Bitbucket authentication failed. Check your username and App Password." },
        { status: 401 }
      )
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
