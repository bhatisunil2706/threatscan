import { PageHeader, DocSection, Steps, Step, Note, Tip, DocTable, OnThisPage, P, Code } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",   label: "Overview" },
  { id: "connect",    label: "Connecting a provider" },
  { id: "providers",  label: "Supported providers" },
  { id: "privacy",    label: "What is sent to the model" },
  { id: "library",    label: "Library mode (no AI)" },
  { id: "disconnect", label: "Disconnecting" },
]

export default function AiConfigurationPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="AI Configuration"
          description="Choose the model that reviews threats, judges pull requests and generates diagrams: a hosted API, Amazon Bedrock, or a model you run yourself."
        />

        <DocSection id="overview" title="Overview">
          <P>
            One AI provider serves the whole installation. It is used to review threat-library candidates
            and write system-specific threats, for the TM Checker and pull-request checks, for topology
            suggestions in the wizard, and for repository diagrams. Admins configure it; credentials are stored
            in the database and are never returned to the browser.
          </P>
          <Note>There is no fallback to environment-variable API keys: configure the provider in Integrations.</Note>
        </DocSection>

        <DocSection id="connect" title="Connecting a provider">
          <Steps>
            <Step number={1} title="Open Integrations">Go to <strong>Dashboard → Integrations → AI Provider</strong> (Admins only).</Step>
            <Step number={2} title="Choose a provider">Pick one of the providers below.</Step>
            <Step number={3} title="Fill in its fields">API key, endpoint, region or model, depending on the provider.</Step>
            <Step number={4} title="Connect">New analyses use the provider immediately.</Step>
          </Steps>
        </DocSection>

        <DocSection id="providers" title="Supported providers">
          <DocTable
            headers={["Provider", "Needs", "Notes"]}
            rows={[
              ["OpenAI", "API key; model optional", "Structured output with JSON schema"],
              ["Anthropic", "API key; model optional", "Structured output with forced tool use"],
              ["GitHub Copilot", "Copilot token", "JSON mode"],
              ["Ollama (local)", "Endpoint (e.g. http://ollama:11434) and model", "Keeps data on your infrastructure"],
              ["OpenAI-compatible", "Endpoint (…/v1), model, key if required", "vLLM, LM Studio, LiteLLM and other gateways"],
              ["Amazon Bedrock", "AWS region and model id", "Credentials from the server's AWS chain; needs bedrock:InvokeModel"],
            ]}
          />
          <Tip>
            Default model names can be set with <Code>DEFAULT_ANTHROPIC_MODEL</Code>, <Code>DEFAULT_OPENAI_MODEL</Code> and
            <Code> DEFAULT_OLLAMA_MODEL</Code>. Larger models give better threat reviews; local models work but
            may reject fewer irrelevant candidates.
          </Tip>
        </DocSection>

        <DocSection id="privacy" title="What is sent to the model">
          <DocTable
            headers={["Feature", "Sent"]}
            rows={[
              ["Threat analysis", "System description, tech stack, data classes, roles, compliance, deployment, the confirmed diagram, an excerpt of the requirements document, and threat candidates"],
              ["PR checks", "PR title, changed file paths and the detected signals (not the full diff)"],
              ["Wizard suggestions", "System description, tech stack and roles"],
              ["Repository diagrams", "Content of selected repository files read during the scan"],
            ]}
          />
          <P>Text from your inputs is marked as data in every prompt so instructions inside it are not followed. Check your provider&apos;s data-retention terms, or use Ollama, a self-hosted server or Bedrock if data must stay in your environment.</P>
        </DocSection>

        <DocSection id="library" title="Library mode (no AI)">
          <P>
            Without a provider, the threat library still produces grounded candidates with CWE/CAPEC and
            compliance tags; they just aren&apos;t reviewed or reworded for your system. The demo seed and the
            evaluation script (<Code>npm run eval</Code>) use this mode.
          </P>
        </DocSection>

        <DocSection id="disconnect" title="Disconnecting">
          <P>Use <strong>Disconnect</strong> in the AI Provider card. Analysis that needs a model will then fail with a message pointing to Integrations.</P>
        </DocSection>
      </div>
      <OnThisPage links={TOC} />
    </div>
  )
}
