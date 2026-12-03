import { PageHeader, DocSection, DocTable, OnThisPage, Note, P, Code, CodeBlock } from "@/components/docs/DocComponents"

const TOC = [
  { id: "api",   label: "API endpoints" },
  { id: "env",   label: "Environment variables" },
]

export default function AdminReferencePage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Admin Reference"
          description="A reference for system administrators — API endpoint listing and environment variable configuration."
        />

        <DocSection id="api" title="API endpoints">
          <Note>
            All API endpoints (except <Code>/api/health</Code> and <Code>/api/auth/*</Code>) require
            an authenticated session. Role requirements are noted per endpoint.
          </Note>

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Authentication</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["POST", "/api/auth/register",       "Register (first account becomes Admin; afterwards only if ALLOW_SELF_REGISTRATION=true)", "Public"],
              ["POST", "/api/me/password",         "Change own password (required after an admin-created account's first sign-in)", "Any authenticated user"],
              ["GET",  "/api/auth/[...nextauth]",  "NextAuth.js session handler",                     "Public"],
              ["GET",  "/api/me",                  "Returns current user profile, role, and scope",   "Any authenticated user"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Projects</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET",    "/api/projects",                 "List projects (scope-filtered)",              "Developer+"],
              ["POST",   "/api/projects",                 "Create a project",                            "Developer+"],
              ["GET",    "/api/projects/[id]",            "Get project detail",                          "Developer+"],
              ["PATCH",  "/api/projects/[id]",            "Update project metadata or status",           "Developer+"],
              ["DELETE", "/api/projects/[id]",            "Delete project and all its data",             "Developer+"],
              ["GET",    "/api/projects/[id]/export",     "Export latest threat model (JSON or CSV)",    "Developer+"],
              ["GET",    "/api/projects/[id]/trends",     "8-week risk trend data",                      "Developer+"],
              ["GET",    "/api/projects/[id]/members",    "Project-relevant users for assignee picker",  "Developer+"],
              ["GET",    "/api/projects/[id]/watch",      "Get watch status",                            "Developer+"],
              ["POST",   "/api/projects/[id]/watch",      "Toggle watch/unwatch",                        "Developer+"],
              ["GET",    "/api/projects/[id]/integrations","Get project integration config",             "Policy Manager+"],
              ["POST",   "/api/projects/[id]/integrations","Upsert project integration config",         "Policy Manager+"],
              ["DELETE", "/api/projects/[id]/integrations","Remove project integration",                "Policy Manager+"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Threat Models</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["POST",   "/api/threat-models",                           "Create threat model + trigger AI analysis (rate-limited 10/min)", "Developer+"],
              ["POST",   "/api/threat-models/[id]/rerun",                "Re-run analysis, optionally with updated form fields",           "Author, project owner or Security Champion+"],
              ["GET",    "/api/threat-models/[id]/dfd",                  "Data-flow diagram (confirmed, or a draft from the form) and engines", "Project access"],
              ["PUT",    "/api/threat-models/[id]/dfd",                  "Save the diagram; confirm=true marks it reviewed",               "Developer+ with project access"],
              ["POST",   "/api/threat-models/[id]/dfd/import",           "Merge Terraform / Kubernetes / OpenAPI into the diagram",        "Developer+ with project access"],
              ["POST",   "/api/threat-models/[id]/analyze",              "Run engines on the confirmed diagram (mode ai | library)",       "Author or Security Champion+"],
              ["GET",    "/api/threat-models/[id]/export",               "Export: format=json | agents | claude | cursor | copilot",       "Project access"],
              ["GET",    "/api/threat-models/[id]/comments",             "List comments on a threat model",                                 "Developer+"],
              ["POST",   "/api/threat-models/[id]/comments",             "Add a comment",                                                   "Developer+"],
              ["GET",    "/api/threat-models/[id]/threats",              "List threats for a threat model",                                 "Developer+"],
              ["POST",   "/api/threat-models/[id]/upload-diagram",       "Upload architecture diagram (rate-limited 20/min)",               "Developer+"],
              ["POST",   "/api/threat-models/[id]/upload-prd",           "Upload PRD PDF",                                                  "Developer+"],
              ["POST",   "/api/threat-models/recover-stuck",             "Reset analyses stuck in ANALYZING state",                         "Admin only"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Threats</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET",    "/api/threat-models/threats/[threatId]",          "Get threat detail",                   "Developer+"],
              ["PATCH",  "/api/threat-models/threats/[threatId]",          "Update threat (status, assignee, etc)","Developer+"],
              ["DELETE", "/api/threat-models/threats/[threatId]",          "Delete a threat",                     "Developer+"],
              ["POST",   "/api/threat-models/threats/[threatId]/push-jira","Push threat to Jira",                 "Policy Manager+"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Repositories, Git hosts & webhooks</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET",    "/api/projects/[id]/repositories",                  "Linked repositories and recent PR checks",             "Project access"],
              ["POST",   "/api/projects/[id]/repositories",                  "Link or update a repository",                          "Project owner or Security Champion+"],
              ["DELETE", "/api/projects/[id]/repositories?repositoryId=…",   "Unlink a repository",                                  "Project owner or Security Champion+"],
              ["POST",   "/api/projects/[id]/repositories/[repoId]/drift",   "Scan now and compare with the last snapshot",          "Developer+ with project access"],
              ["GET",    "/api/integrations/git",                            "Connected Git hosts",                                  "Any authenticated user"],
              ["GET",    "/api/integrations/git/[provider]/repos",           "Repositories visible to the configured token",         "Developer+"],
              ["POST",   "/api/integrations/git/[provider]/scan",            "Scan a repository for services, stack and auth",       "Developer+"],
              ["POST",   "/api/webhooks/git/[provider]",                     "PR checks and drift (github | gitlab | bitbucket)",    "Webhook signature"],
            ]}
          />
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">TM Checker</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["POST", "/api/checker", "Run a TM necessity check (rate-limited 20/min)", "Developer+"],
              ["GET",  "/api/checker", "List past check results",                         "Developer+"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Integrations (global)</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET",    "/api/integrations", "List global integration configs (credentials masked)", "Policy Manager+"],
              ["POST",   "/api/integrations", "Upsert global integration",                            "Policy Manager+"],
              ["DELETE", "/api/integrations", "Remove global integration",                            "Policy Manager+"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Stats & System</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET", "/api/stats/dashboard", "Dashboard KPIs and chart data (scope-aware)", "Any authenticated user"],
              ["GET", "/api/ai-providers",    "Which AI providers are configured and active", "Any authenticated user"],
              ["GET", "/api/health",          "Liveness check",                               "Public"],
            ]}
          />

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-6">Admin</p>
          <DocTable
            headers={["Method", "Path", "Description", "Auth"]}
            rows={[
              ["GET",    "/api/admin/users",      "List all users",                       "Admin only"],
              ["POST",   "/api/admin/users",      "Invite (create) users",                "Admin only"],
              ["PATCH",  "/api/admin/users/[id]", "Update user role, scope, or projects", "Admin only"],
              ["DELETE", "/api/admin/users/[id]", "Remove a user",                        "Admin only"],
              ["GET",    "/api/admin/projects",   "List all projects (no scope filter)",  "Admin only"],
            ]}
          />
        </DocSection>

        <DocSection id="env" title="Environment variables">
          <DocTable
            headers={["Variable", "Required", "Description"]}
            rows={[
              ["DATABASE_URL",              "Yes", "PostgreSQL connection string"],
              ["NEXTAUTH_SECRET",           "Yes", "Secret for signing session tokens (openssl rand -base64 32)"],
              ["NEXTAUTH_URL",              "Yes", "Public base URL, e.g. http://localhost:3000; also used in links from Slack and PR comments"],
              ["ALLOW_SELF_REGISTRATION",   "No",  "true lets anyone register after the first Admin (default false)"],
              ["TRUSTED_PROXY_HOPS",        "No",  "Number of reverse proxies in front of the app, for client IPs in rate limiting (default 0)"],
              ["POSTGRES_PORT / POSTGRES_PASSWORD", "No", "Docker Compose database port and password"],
              ["DEFAULT_ANTHROPIC_MODEL / DEFAULT_OPENAI_MODEL / DEFAULT_OLLAMA_MODEL", "No", "Fallback model names when none is set in Integrations"],
              ["AWS_REGION",                "No",  "Region for Amazon Bedrock if not set in Integrations (credentials from the AWS chain)"],
              ["NEXT_PUBLIC_REPORT_LOGO_URL / NEXT_PUBLIC_REPORT_FOOTER", "No", "Logo and footer text for PDF reports"],
            ]}
          />
          <Note>
            AI provider keys and integration credentials are not environment variables: Admins set them in
            Dashboard → Integrations. Never commit <Code>.env</Code>; start from <Code>.env.example</Code>.
          </Note>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
