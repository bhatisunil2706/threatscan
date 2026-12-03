import { NextResponse } from "next/server"
import { getAuthContext } from "@/lib/auth/rbac"
import { getBitbucketSettings } from "@/lib/integrations/bitbucket"
import { getGithubSettings, getGitlabSettings, type GitProviderKind } from "@/lib/integrations/git-providers"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/integrations/git — which Git hosts are connected (no credentials returned)
export async function GET(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const [bb, gh, gl] = await Promise.all([getBitbucketSettings(), getGithubSettings(), getGitlabSettings()])
  const providers: Array<{ id: GitProviderKind; label: string }> = []
  if (gh) providers.push({ id: "github", label: "GitHub" })
  if (gl) providers.push({ id: "gitlab", label: "GitLab" })
  if (bb) providers.push({ id: "bitbucket", label: "Bitbucket" })
  return NextResponse.json({ providers })
}
