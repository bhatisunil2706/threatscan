import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, Tip, DocTable, DefList, OnThisPage, P } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",          label: "Overview" },
  { id: "access",            label: "Access & permissions" },
  { id: "jira",              label: "Jira" },
  { id: "jira-setup",        label: "Setting up Jira",         sub: true },
  { id: "jira-push",         label: "Pushing a threat",        sub: true },
  { id: "slack",             label: "Slack" },
  { id: "slack-setup",       label: "Setting up Slack",        sub: true },
  { id: "slack-events",      label: "Notification events",     sub: true },
  { id: "git-hosts",         label: "GitHub, GitLab, Bitbucket" },
  { id: "ai-provider",       label: "AI Provider" },
  { id: "sso",               label: "Single Sign-On (SSO)" },
  { id: "sso-setup",         label: "Configuring SSO",         sub: true },
  { id: "sso-providers",     label: "Supported IdPs",          sub: true },
  { id: "sso-restart",       label: "Activation & restart",    sub: true },
  { id: "project-vs-global", label: "Per-project vs global" },
]

export default function IntegrationsDocsPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Integrations"
          description="Connect ThreatScan to external tools: Git hosts for repository scans and PR checks, Jira, Slack, the AI provider, and Single Sign-On."
        />

        {/* ── Overview ──────────────────────────────── */}
        <DocSection id="overview" title="Overview">
          <P>
            All integrations are managed from
            <strong> Dashboard → Integrations</strong> (visible only to Admins).
          </P>
          <DocTable
            headers={["Integration", "Purpose"]}
            rows={[
              ["GitHub / GitLab / Bitbucket", "Repository scans, pull-request checks and architecture-drift alerts"],
              ["Jira",        "Push individual threats as Bug issues into a Jira project"],
              ["Slack",       "Send real-time notifications to a Slack channel via an Incoming Webhook"],
              ["AI Provider", "The model that reviews threats, judges pull requests and suggests topology"],
              ["SSO",         "Allow users to sign in via Google, Okta, Azure AD, or any OIDC-compatible IdP"],
            ]}
          />
          <DefList items={[
            { term: "Global config",      def: "Applies to all projects that do not have their own override. Set from Dashboard → Integrations." },
            { term: "Per-project config", def: "Overrides the global Jira or Slack config for one specific project. Set from the project detail page → Integrations tab." },
          ]} />
        </DocSection>

        {/* ── Access ────────────────────────────────── */}
        <DocSection id="access" title="Access & permissions">
          <Warning>
            The <strong>Integrations</strong> section is restricted to users with the <strong>Admin</strong> role.
            The sidebar link is hidden for all other roles, and the API returns <code>403 Admin access required</code>
            if a non-admin attempts to read or modify integration settings.
          </Warning>
          <P>
            If you do not see <strong>Integrations</strong> in your sidebar, your account does not have the
            Admin role. Ask an administrator to update your role from <strong>Dashboard → Users</strong>.
          </P>
        </DocSection>

        {/* ── Jira ──────────────────────────────────── */}
        <DocSection id="jira" title="Jira">
          <DocSubSection id="jira-setup" title="Setting up Jira">
            <Steps>
              <Step number={1} title="Open Integrations">
                In the left sidebar, click <strong>Integrations</strong>.
              </Step>
              <Step number={2} title="Fill in the Jira fields">
                <DocTable
                  headers={["Field", "Description", "Example"]}
                  rows={[
                    ["Jira Base URL",  "Your Jira Cloud base URL",                              "https://yourorg.atlassian.net"],
                    ["Project Key",    "The key of the Jira project to create issues in",       "SEC"],
                    ["Email",          "Email of the Jira user whose API token you are using",  "security@yourorg.com"],
                    ["API Token",      "A Jira API token — not your Atlassian password",        "ATATT3x…"],
                  ]}
                />
              </Step>
              <Step number={3} title="Save">
                Click <strong>Save Settings</strong>. The status card at the top updates to <strong>Connected</strong>.
              </Step>
            </Steps>
            <Note>
              To generate a Jira API token, go to <strong>id.atlassian.com → Security → API tokens</strong>.
              The token is stored in the database (not encrypted at rest yet); only masked characters are shown after saving.
            </Note>
          </DocSubSection>

          <DocSubSection id="jira-push" title="Pushing a threat to Jira">
            <Steps>
              <Step number={1} title="Open a threat model">Navigate to a project and open its latest threat model.</Step>
              <Step number={2} title="Expand a threat">Click a threat row to open its detail panel.</Step>
              <Step number={3} title="Click Push to Jira">Click the <strong>Push to Jira</strong> button.</Step>
              <Step number={4} title="Issue created">
                A Bug issue is created in Jira containing the threat title, description, risk level, and mitigation.
                A <strong>Jira: SEC-42</strong> badge appears on the threat row — clicking it opens the issue directly.
              </Step>
            </Steps>
            <Note>
              Pushing the same threat twice is idempotent. If an issue already exists for the threat, the
              button becomes a link to the existing issue instead of creating a duplicate.
            </Note>
          </DocSubSection>
        </DocSection>

        {/* ── Slack ─────────────────────────────────── */}
        <DocSection id="slack" title="Slack">
          <DocSubSection id="slack-setup" title="Setting up Slack">
            <Steps>
              <Step number={1} title="Create an Incoming Webhook">
                In your Slack workspace, go to <strong>Apps → Incoming Webhooks</strong> and add it to
                a channel. Copy the webhook URL — it starts with{" "}
                <code>https://hooks.slack.com/services/</code>.
              </Step>
              <Step number={2} title="Paste the URL in ThreatScan">
                Open <strong>Dashboard → Integrations</strong>, scroll to the Slack section,
                paste the webhook URL, and click <strong>Save Settings</strong>.
              </Step>
              <Step number={3} title="Send a test message">
                Click <strong>Send Test Message</strong> to confirm the webhook is working.
              </Step>
            </Steps>
            <Warning>
              ThreatScan only accepts webhook URLs from <strong>hooks.slack.com</strong>. Any other
              hostname is rejected for security reasons (SSRF protection).
            </Warning>
          </DocSubSection>

          <DocSubSection id="slack-events" title="Notification events">
            <P>Once Slack is configured, ThreatScan sends notifications for:</P>
            <DocTable
              headers={["Event", "When it fires", "Message content"]}
              rows={[
                ["Analysis complete",  "When a threat model analysis finishes",           "Project name, total threats, critical/high counts"],
                ["Critical threat",    "For each Critical-risk threat found in an analysis", "Threat title, risk, affected component, project"],
                ["Mitigation change",  "When a threat mitigation status is updated",      "Threat title, old → new status, project name"],
              ]}
            />
            <Note>
              Slack notifications are fire-and-forget — a failed notification does not block the
              operation that triggered it. Check the server logs if messages stop arriving.
            </Note>
          </DocSubSection>
        </DocSection>

        {/* ── Git hosts ─────────────────────────────── */}
        <DocSection id="git-hosts" title="GitHub, GitLab and Bitbucket">
          <P>
            Git hosts power <strong>Scan Repo</strong> in the threat model wizard, pull-request checks and
            architecture-drift alerts. Connect any combination of them.
          </P>
          <DocTable
            headers={["Host", "Credential", "Optional"]}
            rows={[
              ["GitHub", "Fine-grained personal access token (Contents read; Pull requests read & write; Metadata read)", "Organisation; API base URL for GitHub Enterprise Server"],
              ["GitLab", "Personal or group access token (read_api; api to comment)", "Group; instance URL for self-managed GitLab"],
              ["Bitbucket Cloud", "Workspace, username and app password (Repositories read)", "Webhook secret"],
            ]}
          />
          <P>
            Each card has <strong>Save &amp; Test Connection</strong>, which lists the repositories the
            credential can see. Set a <strong>webhook secret</strong> to enable PR checks and drift alerts; see
            <a className="text-blue-600 hover:underline" href="/docs/repositories"> Repositories &amp; PR checks</a>.
          </P>
          <Note>Secrets are shown masked after saving. Saving the form again without retyping them keeps the stored values.</Note>
        </DocSection>

        {/* ── AI Provider ───────────────────────────── */}
        <DocSection id="ai-provider" title="AI Provider">
          <P>
            The AI provider reviews threats, judges pull requests and powers wizard suggestions. Supported:
            OpenAI, Anthropic, GitHub Copilot, Amazon Bedrock, Ollama and OpenAI-compatible servers. Setup,
            the data each feature sends, and library mode are covered in
            <a className="text-blue-600 hover:underline" href="/docs/ai-configuration"> AI Configuration</a>.
          </P>
        </DocSection>

        {/* ── SSO ───────────────────────────────────── */}
        <DocSection id="sso" title="Single Sign-On (SSO)">
          <P>
            SSO lets users sign in to ThreatScan using their corporate identity provider instead of
            a local password. ThreatScan supports OAuth 2.0 / OIDC.
          </P>

          <DocSubSection id="sso-setup" title="Configuring SSO">
            <Steps>
              <Step number={1} title="Register ThreatScan in your IdP">
                Create an OAuth 2.0 / OIDC application in your identity provider. Set the
                <strong> Redirect / Callback URL</strong> to:
                <br />
                <code>https://&lt;your-domain&gt;/api/auth/callback/&lt;provider&gt;</code>
                <br />
                Replace <code>&lt;provider&gt;</code> with <code>google</code>, <code>okta</code>,{" "}
                <code>azure-ad</code>, or <code>oidc</code> depending on your IdP.
              </Step>
              <Step number={2} title="Open Integrations">
                Go to <strong>Dashboard → Integrations</strong> and scroll to the <strong>SSO</strong> section.
              </Step>
              <Step number={3} title="Select your identity provider">
                Click the appropriate provider button.
              </Step>
              <Step number={4} title="Enter credentials">
                <DocTable
                  headers={["Field", "When required", "Description"]}
                  rows={[
                    ["Client ID",     "Always",                    "The OAuth client ID from your IdP"],
                    ["Client Secret", "Always",                    "The OAuth client secret from your IdP"],
                    ["Issuer URL",    "Okta and Generic OIDC",     "The OIDC discovery endpoint (e.g. https://yourorg.okta.com)"],
                    ["Tenant ID",     "Microsoft Azure AD only",   "Your Azure Active Directory tenant GUID"],
                  ]}
                />
              </Step>
              <Step number={5} title="Save">
                Click <strong>Save Settings</strong>. The configuration is stored in the database; secrets are masked after saving.
              </Step>
              <Step number={6} title="Restart the server">
                SSO requires a server restart to activate. See <a href="#sso-restart" className="text-blue-600 hover:underline">Activation &amp; restart</a> below.
              </Step>
            </Steps>
          </DocSubSection>

          <DocSubSection id="sso-providers" title="Supported identity providers">
            <DocTable
              headers={["Provider", "Protocol", "Extra fields needed"]}
              rows={[
                ["Google Workspace", "OAuth 2.0",  "Client ID, Client Secret"],
                ["Okta",             "OIDC",        "Client ID, Client Secret, Issuer URL"],
                ["Microsoft Azure AD","OAuth 2.0", "Client ID, Client Secret, Tenant ID"],
                ["Generic OIDC",     "OIDC",        "Client ID, Client Secret, Issuer URL"],
              ]}
            />
          </DocSubSection>

          <DocSubSection id="sso-restart" title="Activation & restart">
            <Warning>
              Saving SSO credentials in the UI stores them in the database but does <strong>not</strong> activate
              the sign-in button immediately. A server restart is required for the new provider to appear on
              the login page. This is standard behaviour for self-hosted Next.js applications.
            </Warning>
            <P>
              After restarting, a <strong>Sign in with [Provider]</strong> button will appear on the
              <code>/login</code> page alongside the existing email/password form.
              Existing local accounts are not affected — users can still log in with their password.
            </P>
            <Tip>
              To test SSO before rolling it out to all users, create a test account in your IdP that
              maps to an existing ThreatScan user email address.
            </Tip>
          </DocSubSection>
        </DocSection>

        {/* ── Per-project vs global ─────────────────── */}
        <DocSection id="project-vs-global" title="Per-project vs global configuration">
          <P>
            Jira and Slack support both global and per-project configuration. AI Provider and SSO are
            global-only.
          </P>
          <DocTable
            headers={["Scenario", "Config used"]}
            rows={[
              ["Project has its own Jira config",           "Project-level config"],
              ["Project has no Jira config",                "Global Jira config (if set)"],
              ["Neither project nor global is configured",  "Jira push button is disabled"],
            ]}
          />
          <Steps>
            <Step number={1} title="Open the project">Navigate to the project detail page.</Step>
            <Step number={2} title="Go to the Integrations tab">Click the <strong>Integrations</strong> tab inside the project.</Step>
            <Step number={3} title="Configure override">Enter project-specific Jira or Slack credentials and click <strong>Save</strong>.</Step>
          </Steps>
          <Note>
            Per-project overrides are useful when different teams use different Jira projects or Slack channels.
          </Note>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
