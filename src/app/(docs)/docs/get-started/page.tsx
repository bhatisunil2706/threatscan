import { PageHeader, DocSection, Steps, Step, Note, Tip, DocTable, OnThisPage, P, Code, CodeBlock } from "@/components/docs/DocComponents"

const TOC = [
  { id: "install",    label: "Install" },
  { id: "first-user", label: "First sign-in" },
  { id: "demo",       label: "Explore the demo" },
  { id: "provider",   label: "Connect an AI provider" },
  { id: "first-tm",   label: "Your first threat model" },
  { id: "next",       label: "Next steps" },
]

export default function GetStartedPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Get Started"
          description="Install ThreatScan, sign in, explore the demo projects and run your first threat model."
        />

        <DocSection id="install" title="Install">
          <P>You need Node.js 22 LTS (20.19+ or 24+ also work), Docker and npm. From a clone of the repository:</P>
          <CodeBlock>{`./setup.sh       # .env, PostgreSQL, npm install, migrations
npm run dev      # http://localhost:3000`}</CodeBlock>
          <Tip>If another PostgreSQL already uses port 5432, run <Code>POSTGRES_PORT=5433 ./setup.sh</Code>. The repository&apos;s SETUP_GUIDE.md covers manual steps and troubleshooting.</Tip>
        </DocSection>

        <DocSection id="first-user" title="First sign-in">
          <Steps>
            <Step number={1} title="Register">Open <Code>/register</Code>. The first account becomes the <strong>Admin</strong>.</Step>
            <Step number={2} title="Sign-up closes">After that, only Admins add users (Dashboard → Users), unless <Code>ALLOW_SELF_REGISTRATION=true</Code>.</Step>
            <Step number={3} title="New users">People added by an Admin get a temporary password and choose their own at first sign-in.</Step>
          </Steps>
        </DocSection>

        <DocSection id="demo" title="Explore the demo">
          <CodeBlock>{`npm run seed:demo`}</CodeBlock>
          <DocTable
            headers={["Project", "Shows"]}
            rows={[
              ["Demo: Payments Platform", "STRIDE + privacy threats, a drift banner, sample PR checks, mitigation in progress"],
              ["Demo: Customer Support Assistant", "STRIDE + privacy + AI threats for an LLM agent with RAG"],
              ["Demo: Nightly Reporting Job", "A small internal system that is nearly done"],
            ]}
          />
          <Note>The demo runs in library mode, so it needs no AI key. <Code>npm run seed:demo -- --reset</Code> recreates it.</Note>
        </DocSection>

        <DocSection id="provider" title="Connect an AI provider">
          <P>As Admin, open <strong>Integrations → AI Provider</strong> and connect OpenAI, Anthropic, GitHub Copilot, Amazon Bedrock, Ollama or an OpenAI-compatible server. See <a className="text-blue-600 hover:underline" href="/docs/ai-configuration">AI Configuration</a>.</P>
        </DocSection>

        <DocSection id="first-tm" title="Your first threat model">
          <Steps>
            <Step number={1} title="Create a project">Projects → New Project: name, description, criticality.</Step>
            <Step number={2} title="Describe the system">New Threat Model opens the wizard. Fill it in, or use Scan Repo / AI Suggest.</Step>
            <Step number={3} title="Review the diagram">Open <strong>Review data-flow diagram</strong>, fix elements, zones, flows and tags.</Step>
            <Step number={4} title="Choose engines and analyse">Tick STRIDE, Privacy and/or AI, then <strong>Confirm &amp; analyse</strong>.</Step>
            <Step number={5} title="Work the list">Assign threats, set status, push to Jira, export reports or coding-agent rules.</Step>
          </Steps>
          <P>Details are in <a className="text-blue-600 hover:underline" href="/docs/threat-modeling">Threat Modeling</a>.</P>
        </DocSection>

        <DocSection id="next" title="Next steps">
          <DocTable
            headers={["Goal", "Read"]}
            rows={[
              ["Catch changes that need review", "Repositories & PR checks"],
              ["Decide quickly whether a feature needs a model", "TM Checker"],
              ["Set up Jira, Slack, SSO and Git hosts", "Integrations"],
              ["Invite your team and set roles", "Users & Access"],
            ]}
          />
        </DocSection>
      </div>
      <OnThisPage links={TOC} />
    </div>
  )
}
