import { PageHeader, DocSection, Steps, Step, Note, Warning, Tip, OnThisPage, P } from "@/components/docs/DocComponents"

const TOC = [
  { id: "prerequisites", label: "Prerequisites" },
  { id: "login",         label: "Step 1 — Log in" },
  { id: "project",       label: "Step 2 — Create a project" },
  { id: "threat-model",  label: "Step 3 — Run a threat model" },
  { id: "results",       label: "Step 4 — Read the results" },
  { id: "next",          label: "Next steps" },
]

export default function GetStartedPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Get Started"
          description="Go from zero to your first AI-generated threat model in under 10 minutes."
        />

        <DocSection id="prerequisites" title="Prerequisites">
          <P>Before you begin, make sure the following are in place:</P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1.5 ml-1">
            <li>You have been invited to ThreatScan by an Admin, or self-registered at <strong>/register</strong>.</li>
            <li>At least one AI provider API key has been configured by your Admin (OpenAI, Anthropic, or GitHub Copilot). See <a href="/docs/ai-configuration" className="text-blue-600 hover:underline">AI Configuration</a>.</li>
            <li>You have a system or application you want to model — you will need a brief description of what it does.</li>
          </ul>
          <Note>
            If you are an Admin setting up ThreatScan for the first time, configure your AI provider key in the <strong>.env</strong> file before inviting other users. See <a href="/docs/ai-configuration" className="text-blue-600 hover:underline">AI Configuration</a>.
          </Note>
        </DocSection>

        <DocSection id="login" title="Step 1 — Log in">
          <Steps>
            <Step number={1} title="Navigate to ThreatScan">
              Open your browser and go to the ThreatScan URL (e.g. <strong>http://localhost:3000</strong>).
              You will be redirected to the login page automatically.
            </Step>
            <Step number={2} title="Enter your credentials">
              Enter the <strong>email address</strong> and <strong>password</strong> provided in your invitation.
              If this is your first login, you will be prompted to change your temporary password.
            </Step>
            <Step number={3} title="Arrive at the Dashboard">
              After a successful login you land on the <strong>Dashboard</strong>, which shows KPI tiles and
              charts. If this is a fresh installation, all counts will be zero.
            </Step>
          </Steps>
          <Warning>
            If you see a &quot;Invalid credentials&quot; error, check that you are using the exact email
            address in your invitation. Passwords are case-sensitive.
          </Warning>
        </DocSection>

        <DocSection id="project" title="Step 2 — Create your first project">
          <P>
            A <strong>project</strong> represents a single system or application. All threat models for that
            system live inside one project.
          </P>
          <Steps>
            <Step number={1} title="Go to Projects">
              In the left sidebar, click <strong>Projects</strong>.
            </Step>
            <Step number={2} title="Click New Project">
              Click the <strong>New Project</strong> button in the top-right corner of the Projects page.
            </Step>
            <Step number={3} title="Fill in the details">
              Enter a <strong>Project name</strong> (e.g. &quot;Payment Service&quot;) and a short
              <strong> Description</strong> of the system. Click <strong>Create Project</strong>.
            </Step>
            <Step number={4} title="Project is created">
              You are taken to the project detail page. The project starts in <strong>Draft</strong> status.
              You are now ready to create a threat model.
            </Step>
          </Steps>
        </DocSection>

        <DocSection id="threat-model" title="Step 3 — Run your first threat model">
          <P>
            A threat model is created by walking through a multi-step wizard that collects information
            about your system. The AI uses this information to perform STRIDE analysis.
          </P>
          <Steps>
            <Step number={1} title="Open the New Threat Model wizard">
              From your project detail page, click <strong>New Threat Model</strong>. The six-step wizard opens.
            </Step>
            <Step number={2} title="Step 1 of 6 — Name">
              Give your threat model a name (e.g. &quot;Initial Analysis — v1&quot;). This is optional;
              if left blank it defaults to &quot;Initial Analysis&quot;.
            </Step>
            <Step number={3} title="Step 2 of 6 — System Description">
              Write a clear description of what your system does, who uses it, and what data it handles.
              <strong> Minimum 50 characters.</strong> The more detail you provide, the more accurate the
              threat model will be.
            </Step>
            <Step number={4} title="Step 3 of 6 — Architecture">
              Optionally add your service topology: define each service (name, type, whether it is
              internet-facing, authentication method) and the connections between them. You can also
              upload an architecture diagram image (PNG, JPG, or WebP, max 5 MB).
            </Step>
            <Step number={5} title="Step 4 of 6 — Tech Stack &amp; Context">
              Select the technologies your system uses, the data classification levels it handles
              (e.g. PII, Financial), the user roles that interact with it, external dependencies,
              compliance requirements (e.g. PCI-DSS, HIPAA), and the deployment model.
            </Step>
            <Step number={6} title="Step 5 of 6 — PRD (optional)">
              Upload a Product Requirements Document (PDF, max 10 MB). ThreatScan will extract
              security-relevant context from it automatically.
            </Step>
            <Step number={7} title="Step 6 of 6 — Review &amp; Submit">
              Review your inputs. Click <strong>Run Analysis</strong>. The AI will begin STRIDE analysis —
              this typically takes 20–60 seconds depending on the AI provider.
            </Step>
          </Steps>
          <Note>
            While the analysis is running, the threat model shows an <strong>Analyzing</strong> status
            indicator. Do not navigate away — the page will update automatically when complete.
          </Note>
        </DocSection>

        <DocSection id="results" title="Step 4 — Read the results">
          <P>
            Once analysis completes, the threat model page displays all identified threats organised by
            STRIDE category and risk level.
          </P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-2 ml-1 mb-4">
            <li>
              <strong>Risk levels</strong> are: <span className="text-red-600 font-medium">Critical</span>,{" "}
              <span className="text-orange-600 font-medium">High</span>,{" "}
              <span className="text-yellow-600 font-medium">Medium</span>, and{" "}
              <span className="text-green-600 font-medium">Low</span>.
            </li>
            <li><strong>Each threat</strong> shows the affected component, likelihood, impact, and recommended mitigation.</li>
            <li><strong>Mitigation status</strong> starts as <em>Open</em>. You can update it to In Progress, Resolved, or Accepted.</li>
            <li><strong>Assign</strong> threats to team members to track ownership.</li>
            <li><strong>Trust boundaries</strong> are listed below the threat list — these show the AI-identified security perimeters in your system.</li>
          </ul>
          <Tip>
            Start by filtering on <strong>Critical</strong> and <strong>High</strong> risk threats. These
            should be reviewed and assigned before lower-priority items.
          </Tip>
        </DocSection>

        <DocSection id="next" title="Next steps">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
            {[
              { href: "/docs/threat-modeling", label: "Threat Modeling →", desc: "Deep dive into the wizard and managing threats" },
              { href: "/docs/integrations",    label: "Integrations →",    desc: "Push threats to Jira and get Slack notifications" },
              { href: "/docs/tm-checker",      label: "TM Checker →",      desc: "Quickly assess if a feature needs a threat model" },
              { href: "/docs/users-and-access",label: "Users & Access →",  desc: "Invite your team and assign roles" },
            ].map(({ href, label, desc }) => (
              <a key={href} href={href} className="block p-3 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-400 transition-colors">
                <p className="text-sm font-medium text-blue-600">{label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
              </a>
            ))}
          </div>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
