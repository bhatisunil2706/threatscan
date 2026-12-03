import { NextResponse } from "next/server"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import { getBitbucketSettings, listProjects } from "@/lib/integrations/bitbucket"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// GET /api/integrations/bitbucket/projects
// Returns all Bitbucket Projects in the configured workspace.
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

  try {
    const projects = await listProjects(settings)
    return NextResponse.json({ projects, workspace: settings.workspace })
  } catch (err: unknown) {
    const msg = (err as Error).message ?? "Failed to list projects"
    if (msg.includes("403") || msg.includes("401")) {
      return NextResponse.json(
        { error: "Bitbucket authentication failed. Check your username and App Password." },
        { status: 401 }
      )
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
