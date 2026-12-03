import { NextResponse } from "next/server"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import {
  getBitbucketSettings,
  listRepositories,
  listRepositoriesByProject,
  isValidProjectKey,
} from "@/lib/integrations/bitbucket"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/integrations/bitbucket/repos
// Optional ?projectKey=MYKEY to filter repos belonging to a Bitbucket project.
// Returns list of repos in the configured workspace. Used by the wizard repo picker.
export async function GET(req: NextRequest) {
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

  const projectKey = req.nextUrl.searchParams.get("projectKey")?.trim() || null
  if (projectKey && !isValidProjectKey(projectKey)) {
    return NextResponse.json({ error: "Invalid project key" }, { status: 400 })
  }

  try {
    const repos = projectKey
      ? await listRepositoriesByProject(settings, projectKey)
      : await listRepositories(settings)
    return NextResponse.json({ repos, workspace: settings.workspace })
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Failed to list repositories"
    // Surface auth errors clearly
    if (msg.includes("403") || msg.includes("401")) {
      return NextResponse.json(
        { error: "Bitbucket authentication failed. Check your username and App Password." },
        { status: 401 }
      )
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
