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
              ["POST", "/api/auth/register",       "Self-register a new account",                     "Public"],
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
              ["POST",   "/api/threat-models/[id]/rerun",                "Re-run AI analysis (rate-limited 10/min)",                        "Security Champion+"],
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
              ["DATABASE_URL",          "Yes", "PostgreSQL connection string — e.g. postgresql://user:pass@host:5432/dbname"],
              ["NEXTAUTH_SECRET",       "Yes", "Random secret used to sign JWT session tokens. Generate with: openssl rand -base64 32"],
              ["NEXTAUTH_URL",          "Yes", "The public base URL of ThreatScan — e.g. http://localhost:3000"],
              ["OPENAI_API_KEY",        "One of these three is required", "OpenAI API key (must start with sk-)"],
              ["ANTHROPIC_API_KEY",     "One of these three is required", "Anthropic API key (must start with sk-ant-)"],
              ["GITHUB_COPILOT_TOKEN",  "One of these three is required", "GitHub Copilot personal access token"],
              ["NODE_EXTRA_CA_CERTS",   "No",  "Path to a custom CA bundle — used when ThreatScan runs behind a corporate TLS proxy"],
              ["NODE_ENV",              "No",  "Set to production in deployed environments"],
            ]}
          />
          <Note>
            Never commit your <Code>.env</Code> file to source control. A safe template with
            placeholder values is available at <Code>.env.example</Code> in the project root.
          </Note>
          <CodeBlock>{`.env.example reference:

DATABASE_URL=postgresql://threatscan:password@localhost:5432/threatscan
NEXTAUTH_SECRET=generate-with-openssl-rand-base64-32
NEXTAUTH_URL=http://localhost:3000
OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...
# GITHUB_COPILOT_TOKEN=...`}</CodeBlock>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
