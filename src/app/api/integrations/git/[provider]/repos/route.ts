import { NextResponse } from "next/server"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import { GIT_PROVIDERS, listRepos, type GitProviderKind } from "@/lib/integrations/git-providers"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/integrations/git/:provider/repos — repositories visible to the connected token
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only users cannot access repositories." }, { status: 403 })
  }
  const { provider } = await params
  if (!GIT_PROVIDERS.includes(provider as GitProviderKind)) {
    return NextResponse.json({ error: "Unknown provider" }, { status: 404 })
  }
  try {
    const repos = await listRepos(provider as GitProviderKind)
    return NextResponse.json({
      repos,
      // Shape the existing repo picker expects
      legacy: repos.map((r) => ({ slug: r.id, fullName: r.id, description: "", mainBranch: r.defaultBranch })),
    })
  } catch (err) {
    const msg = (err as Error).message ?? "Failed to list repositories"
    const label = { github: "GitHub", gitlab: "GitLab", bitbucket: "Bitbucket" }[provider as GitProviderKind]
    if (/not configured/.test(msg)) return NextResponse.json({ error: msg.slice(0, 300) }, { status: 404 })
    if (/\b(401|403)\b/.test(msg)) {
      return NextResponse.json(
        { error: `${label} rejected the token (${/\b403\b/.test(msg) ? "403" : "401"}). Update it in Integrations.` },
        { status: 401 }
      )
    }
    return NextResponse.json({ error: msg.slice(0, 300) }, { status: 502 })
  }
}
