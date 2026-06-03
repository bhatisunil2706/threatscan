import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, DocTable, OnThisPage, P, Code } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",    label: "Overview" },
  { id: "connect",     label: "Connecting a provider" },
  { id: "providers",   label: "Supported providers" },
  { id: "openai",      label: "OpenAI",          sub: true },
  { id: "anthropic",   label: "Anthropic",        sub: true },
  { id: "copilot",     label: "GitHub Copilot",   sub: true },
  { id: "disconnect",  label: "Disconnecting" },
  { id: "check",       label: "Checking status" },
]

export default function AiConfigurationPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="AI Configuration"
          description="ThreatScan uses AI to perform STRIDE analysis and run TM Checker verdicts. AI providers are configured entirely through the UI — no environment variables or server restarts required."
        />

        <DocSection id="overview" title="Overview">
          <P>
            ThreatScan supports three AI providers: <strong>OpenAI</strong>,{" "}
            <strong>Anthropic</strong>, and <strong>GitHub Copilot</strong>. An administrator
            connects a provider once via <strong>Dashboard → Integrations → AI Provider</strong>.
            The API key is stored securely in the database and takes effect immediately — no
            deployment or server restart needed.
          </P>
          <Warning>
            Only one provider can be active at a time. Connecting a new provider replaces the
            previous one.
          </Warning>
        </DocSection>

        <DocSection id="connect" title="Connecting a provider">
          <Steps>
            <Step number={1} title="Open Integrations">
              In the dashboard sidebar, click <strong>Integrations</strong>. This page is visible
              to Admins only.
            </Step>
            <Step number={2} title="Choose your provider">
              In the <strong>AI Provider</strong> card, select one of the three provider tiles:
              OpenAI, Anthropic, or GitHub Copilot.
            </Step>
            <Step number={3} title="Enter your API key">
              Paste your API key into the <strong>API Key</strong> field. Optionally override the
              default model in the <strong>Model override</strong> field.
            </Step>
            <Step number={4} title="Click Connect">
              Click the <strong>Connect</strong> button. The card immediately updates to show the
              connected provider. All users can now run threat analysis and TM Checker.
            </Step>
          </Steps>
          <Note>
            The API key is stored encrypted in the database and is never exposed in the UI after
            saving. To rotate the key, use <strong>Update credentials</strong> in the connected
            state.
          </Note>
        </DocSection>

        <DocSection id="providers" title="Supported providers">

          <DocSubSection id="openai" title="OpenAI (recommended)">
            <P>
              Uses <strong>GPT-4o</strong> for both STRIDE analysis and TM Checker. GPT-4o supports
              vision — architecture diagrams are visually analysed.
            </P>
            <DocTable
              headers={["Item", "Detail"]}
              rows={[
                ["API key format",   "Must start with sk-"],
                ["Default model",    "gpt-4o"],
                ["Vision support",   "Yes — architecture diagrams analysed visually"],
                ["JSON mode",        "Yes"],
              ]}
            />
          </DocSubSection>

          <DocSubSection id="anthropic" title="Anthropic">
            <P>
              Uses <strong>Claude Opus</strong> for STRIDE analysis and TM Checker. Supports vision
              for architecture diagrams.
            </P>
            <DocTable
              headers={["Item", "Detail"]}
              rows={[
                ["API key format",   "Must start with sk-ant-"],
                ["Default model",    "claude-opus-4-5"],
                ["Vision support",   "Yes"],
                ["Max output tokens","8,000"],
              ]}
            />
          </DocSubSection>

          <DocSubSection id="copilot" title="GitHub Copilot">
            <P>
              Uses <strong>GPT-4o</strong> via the GitHub Copilot API. Suitable for organisations
              with a GitHub Copilot Enterprise licence.
            </P>
            <DocTable
              headers={["Item", "Detail"]}
              rows={[
                ["Token format",     "GitHub personal access token with copilot scope"],
                ["Default model",    "gpt-4o (via GitHub Copilot endpoint)"],
                ["Vision support",   "Limited — depends on Copilot endpoint capabilities"],
                ["JSON mode",        "Not supported on the TM Checker path"],
              ]}
            />
            <Note>
              Generate a token at{" "}
              <strong>github.com → Settings → Developer settings → Personal access tokens</strong>{" "}
              with the <Code>copilot</Code> scope.
            </Note>
          </DocSubSection>
        </DocSection>

        <DocSection id="disconnect" title="Disconnecting a provider">
          <Steps>
            <Step number={1} title="Open Integrations">
              Navigate to <strong>Dashboard → Integrations</strong>.
            </Step>
            <Step number={2} title="Click Disconnect">
              In the <strong>AI Provider</strong> card, click the red <strong>Disconnect</strong>{" "}
              button. The provider is removed immediately. Threat analysis and TM Checker will fail
              until a new provider is connected.
            </Step>
          </Steps>
        </DocSection>

        <DocSection id="check" title="Checking the active provider">
          <P>
            Any user can see the current AI provider status in two places:
          </P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1 ml-1">
            <li>
              <strong>Settings page</strong> — the <em>AI Configuration</em> card shows the active
              provider (violet badge) or a warning if none is connected.
            </li>
            <li>
              <strong>Integrations page</strong> (Admins only) — the summary row and AI Provider
              card show the live connected state.
            </li>
          </ul>
          <Note>
            If no provider is connected, analysis will fail when you attempt to create or re-run a
            threat model. An Admin must connect a provider via Dashboard → Integrations.
          </Note>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
