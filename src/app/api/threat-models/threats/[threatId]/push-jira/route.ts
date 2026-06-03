import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin, canManagePolicy, projectScopeFilter } from "@/lib/auth/rbac"
import { validateJiraUrl } from "@/lib/security/ssrf"

/**
 * POST /api/threat-models/threats/[threatId]/push-jira
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ threatId: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { threatId } = await params

  // Load threat + its project, scoped to the caller's access
  const scopeFilter = projectScopeFilter(authCtx.id, authCtx.scope)
  const threat = await prisma.threat.findFirst({
    where: {
      id: threatId,
      threatModel: {
        project: isAdmin(authCtx.globalRole) || canManagePolicy(authCtx.globalRole)
          ? {}
          : scopeFilter,
      },
    },
    include: {
      threatModel: { include: { project: true } },
    },
  })
  if (!threat) return NextResponse.json({ error: "Threat not found" }, { status: 404 })

  // Already pushed?
  if (threat.jiraIssueKey) {
    return NextResponse.json({ jiraIssueKey: threat.jiraIssueKey, jiraIssueUrl: threat.jiraIssueUrl })
  }

  const projectId = threat.threatModel.projectId

  // Load Jira integration — project-level first, fall back to global
  let integration = await prisma.integration.findFirst({
    where: { projectId, type: "JIRA" },
  })
  if (!integration || !integration.enabled) {
    integration = await prisma.integration.findFirst({
      where: { projectId: null, type: "JIRA" },
    })
  }
  if (!integration || !integration.enabled) {
    return NextResponse.json({ error: "Jira integration not configured or disabled" }, { status: 400 })
  }

  const s = integration.settings as Record<string, string>
  const { jiraUrl, projectKey, email, apiToken } = s

  if (!jiraUrl || !projectKey || !email || !apiToken) {
    return NextResponse.json({ error: "Incomplete Jira settings. Fill in URL, project key, email and API token." }, { status: 400 })
  }

  // Validate jiraUrl against SSRF before making the outbound request
  const ssrfCheck = validateJiraUrl(jiraUrl)
  if (!ssrfCheck.ok) {
    return NextResponse.json({ error: `Invalid Jira URL: ${ssrfCheck.reason}` }, { status: 400 })
  }

  // Map risk level to Jira priority
  const priorityMap: Record<string, string> = {
    CRITICAL: "Highest",
    HIGH: "High",
    MEDIUM: "Medium",
    LOW: "Low",
  }

  const issueBody = {
    fields: {
      project: { key: projectKey },
      summary: `[ThreatScan] ${threat.title}`,
      description: {
        type: "doc",
        version: 1,
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: `STRIDE Category: ${threat.strideCategory.replace(/_/g, " ")}` }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: `Affected Component: ${threat.affectedComponent}` }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: `Risk Level: ${threat.riskLevel}  |  Likelihood: ${threat.likelihood}  |  Impact: ${threat.impact}` }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: `\nDescription:\n${threat.description}` }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: `\nMitigation:\n${threat.mitigation}` }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: `\nProject: ${threat.threatModel.project.name}` }],
          },
        ],
      },
      issuetype: { name: "Bug" },
      priority: { name: priorityMap[threat.riskLevel] ?? "Medium" },
      labels: ["threatscan", "security"],
    },
  }

  const base64 = Buffer.from(`${email}:${apiToken}`).toString("base64")
  const jiraApiUrl = `${jiraUrl.replace(/\/$/, "")}/rest/api/3/issue`

  const jiraRes = await fetch(jiraApiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${base64}`,
    },
    body: JSON.stringify(issueBody),
  })

  if (!jiraRes.ok) {
    const err = await jiraRes.text()
    console.error("[Jira] Failed to create issue:", err)
    return NextResponse.json({ error: `Jira API error: ${jiraRes.status}` }, { status: 502 })
  }

  const jiraData = await jiraRes.json()
  const jiraIssueKey: string = jiraData.key
  const jiraIssueUrl = `${jiraUrl.replace(/\/$/, "")}/browse/${jiraIssueKey}`

  // Persist on threat
  const updated = await prisma.threat.update({
    where: { id: threatId },
    data: { jiraIssueKey, jiraIssueUrl },
  })

  return NextResponse.json({ jiraIssueKey: updated.jiraIssueKey, jiraIssueUrl: updated.jiraIssueUrl })
}
