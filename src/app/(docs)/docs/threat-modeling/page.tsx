import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, Tip, DocTable, DefList, OnThisPage, P, Badge } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",        label: "Overview" },
  { id: "wizard",          label: "The wizard" },
  { id: "wizard-name",     label: "Step 1 — Name",            sub: true },
  { id: "wizard-system",   label: "Step 2 — System",          sub: true },
  { id: "wizard-arch",     label: "Step 3 — Architecture",    sub: true },
  { id: "wizard-tech",     label: "Step 4 — Tech & Context",  sub: true },
  { id: "wizard-prd",      label: "Step 5 — PRD",             sub: true },
  { id: "wizard-review",   label: "Step 6 — Review",          sub: true },
  { id: "stride-output",   label: "Understanding STRIDE output" },
  { id: "trust-boundaries",label: "Trust boundaries" },
  { id: "managing-threats",label: "Managing threats" },
  { id: "manual-threats",  label: "Manual threats" },
  { id: "rerun",           label: "Re-running analysis" },
  { id: "comments",        label: "Comments" },
]

export default function ThreatModelingPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Threat Modeling"
          description="Create a STRIDE threat model for your system using the AI-powered wizard, then track and mitigate every identified threat through to resolution."
        />

        <DocSection id="overview" title="Overview">
          <P>
            A threat model is created inside a project. Each project can have multiple threat model
            versions — useful when your architecture evolves. The AI produces 10–16 specific threats
            for most systems, along with a trust boundary map and a high-level summary.
          </P>
          <P>
            The analysis considers your full system context: service topology, tech stack, data
            classification, user roles, compliance requirements, and optionally an architecture diagram
            and a PRD document.
          </P>
          <Note>
            Only users with a role of <strong>Developer</strong> or higher can create threat models.
            Read-only users can view but not create or modify.
          </Note>
        </DocSection>

        <DocSection id="wizard" title="The threat model wizard">
          <P>
            The wizard is a six-step form. All steps must be completed before the AI analysis runs.
            You can navigate backwards to edit earlier steps before submitting.
          </P>

          <DocSubSection id="wizard-name" title="Step 1 — Name">
            <P>
              Give this threat model a name. This is optional — if left blank it defaults to
              <em> &quot;Initial Analysis&quot;</em>. A name like <em>&quot;Post-auth redesign v2&quot;</em> helps
              distinguish versions.
            </P>
          </DocSubSection>

          <DocSubSection id="wizard-system" title="Step 2 — System Description">
            <P>Describe your system in plain English. Cover:</P>
            <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1 ml-1 mb-3">
              <li>What the system does and its primary purpose</li>
              <li>Who the users are (internal staff, external customers, partner systems)</li>
              <li>What sensitive data it handles</li>
              <li>Key workflows (e.g. authentication, payment processing)</li>
            </ul>
            <Tip>
              Aim for 3–5 paragraphs. Longer, more specific descriptions result in more accurate
              and actionable threat models.
            </Tip>
          </DocSubSection>

          <DocSubSection id="wizard-arch" title="Step 3 — Architecture">
            <P>
              Define your system&apos;s service topology. For each service, provide:
            </P>
            <DocTable
              headers={["Field", "Description"]}
              rows={[
                ["Name", "Service name (e.g. API Gateway, Auth Service)"],
                ["Type", "Service type (e.g. web, database, queue, cache, external)"],
                ["Internet-facing", "Whether the service is directly reachable from the internet"],
                ["Auth", "Authentication method used (e.g. JWT, OAuth2, API Key, None)"],
                ["Description", "Brief description of what the service does"],
              ]}
            />
            <P>
              Then define <strong>connections</strong> between services:
            </P>
            <DocTable
              headers={["Field", "Description"]}
              rows={[
                ["From / To", "Source and destination services"],
                ["Protocol", "e.g. HTTPS, gRPC, AMQP, SQL"],
                ["Data transferred", "What data flows over this connection"],
                ["Encrypted", "Whether the connection is encrypted in transit"],
              ]}
            />
            <P>
              Optionally, upload an <strong>architecture diagram</strong> (PNG, JPG, or WebP, max 5 MB).
              If an AI provider with vision capability is configured (OpenAI GPT-4o or Anthropic Claude),
              the diagram will be analysed visually.
            </P>
          </DocSubSection>

          <DocSubSection id="wizard-tech" title="Step 4 — Tech Stack & Security Context">
            <DocTable
              headers={["Field", "What to enter"]}
              rows={[
                ["Tech stack", "Programming languages, frameworks, databases, cloud platforms (e.g. Node.js, PostgreSQL, AWS ECS)"],
                ["Data classification", "Types of sensitive data handled: PII, Financial, Health, Credentials, etc."],
                ["User roles", "Who accesses the system: End User, Admin, Internal Service, Partner API"],
                ["External dependencies", "Third-party services and APIs your system calls (e.g. Stripe, Twilio, Auth0)"],
                ["Compliance requirements", "Standards you must meet: PCI-DSS, HIPAA, SOC 2, GDPR, ISO 27001"],
                ["Deployment model", "Where the system runs: cloud provider, region, container vs. VM, etc."],
              ]}
            />
          </DocSubSection>

          <DocSubSection id="wizard-prd" title="Step 5 — PRD (optional)">
            <P>
              Upload a Product Requirements Document in <strong>PDF format</strong> (max 10 MB).
              ThreatScan extracts security-relevant sections automatically — authentication
              flows, access controls, data handling policies, and integration points.
            </P>
            <Note>
              The PRD text is included in the AI prompt as additional context. It does not replace
              the system description — both are used together.
            </Note>
          </DocSubSection>

          <DocSubSection id="wizard-review" title="Step 6 — Review & Submit">
            <P>
              A summary of all your inputs is shown. Review each section. To edit, click the
              <strong> Back</strong> button to return to any earlier step.
            </P>
            <P>
              When ready, click <strong>Run Analysis</strong>. The AI begins STRIDE analysis.
              Analysis typically takes <strong>20–60 seconds</strong>.
            </P>
            <Warning>
              Do not close the browser tab while analysis is running. If a tab is accidentally
              closed, an Admin can recover stuck analyses from the Users page.
            </Warning>
          </DocSubSection>
        </DocSection>

        <DocSection id="stride-output" title="Understanding the STRIDE output">
          <P>
            When analysis completes, the threat model shows all identified threats. Each threat
            contains the following fields:
          </P>
          <DocTable
            headers={["Field", "Description"]}
            rows={[
              ["Title", "A short description of the specific threat"],
              ["STRIDE category", "Which of the six STRIDE categories this threat belongs to"],
              ["Affected component", "The service or component where this threat applies"],
              ["Risk level", "Critical / High / Medium / Low — based on likelihood × impact"],
              ["Likelihood", "The AI's assessment of how likely this threat is to be exploited"],
              ["Impact", "What happens if this threat is realised"],
              ["Mitigation", "The recommended control or fix to address this threat"],
              ["Mitigation status", "Current state: Open, In Progress, Resolved, or Accepted"],
            ]}
          />
          <P>The six STRIDE categories and what they mean:</P>
          <DocTable
            headers={["Category", "Meaning", "Example"]}
            rows={[
              ["Spoofing",              "Impersonating a user or system",              "Forged JWT tokens allowing unauthorised access"],
              ["Tampering",             "Modifying data or code without authorisation", "Manipulating API request parameters to alter records"],
              ["Repudiation",           "Denying that an action occurred",             "No audit log for admin actions"],
              ["Information Disclosure","Exposing data to unauthorised parties",       "Stack traces returned in error responses"],
              ["Denial of Service",     "Making a system unavailable",                 "No rate limiting on public endpoints"],
              ["Elevation of Privilege","Gaining higher access than intended",         "IDOR allowing access to other users' data"],
            ]}
          />
        </DocSection>

        <DocSection id="trust-boundaries" title="Trust boundaries">
          <P>
            Below the threat list, ThreatScan shows the <strong>trust boundaries</strong> identified
            in your system. A trust boundary is a point where data or control crosses between
            different levels of trust — for example, between the public internet and your internal
            network, or between a user-facing service and a privileged backend.
          </P>
          <P>
            Trust boundaries help prioritise threats — vulnerabilities at or near a trust boundary
            are typically higher risk than those within a single trust zone.
          </P>
        </DocSection>

        <DocSection id="managing-threats" title="Managing threats">
          <DocSubSection id="mitigation-status" title="Updating mitigation status">
            <P>For each threat, you can track its resolution progress:</P>
            <DefList items={[
              { term: "Open",        def: "Threat has been identified but no action taken yet. Default state." },
              { term: "In Progress", def: "A fix or control is actively being implemented." },
              { term: "Resolved",    def: "The mitigation has been implemented and verified." },
              { term: "Accepted",    def: "The risk has been acknowledged and accepted as-is (with documented justification)." },
            ]} />
            <Steps>
              <Step number={1} title="Find the threat">Click on any threat in the threat list to expand it.</Step>
              <Step number={2} title="Change status">Use the <strong>Status</strong> dropdown to select the new mitigation status.</Step>
              <Step number={3} title="Add notes (optional)">Enter notes in the <strong>Mitigation Notes</strong> field to explain the action taken.</Step>
              <Step number={4} title="Save">Click <strong>Save</strong>. If Slack is configured, a notification is sent.</Step>
            </Steps>
          </DocSubSection>
          <DocSubSection id="assign" title="Assigning a threat">
            <Steps>
              <Step number={1} title="Expand the threat">Click on the threat row to expand its details.</Step>
              <Step number={2} title="Click Assign">Click the <strong>Assignee</strong> field and select a team member from the dropdown.</Step>
              <Step number={3} title="Save">Click <strong>Save</strong>.</Step>
            </Steps>
          </DocSubSection>
        </DocSection>

        <DocSection id="manual-threats" title="Adding manual threats">
          <P>
            If you identify a threat not caught by the AI, you can add it manually.
          </P>
          <Steps>
            <Step number={1} title="Click Add Threat">On the threat model page, click <strong>+ Add Threat</strong>.</Step>
            <Step number={2} title="Fill in the threat details">Enter title, STRIDE category, affected component, risk level, description, and recommended mitigation.</Step>
            <Step number={3} title="Save">Click <strong>Add</strong>. The threat is added to the list and marked as manually created.</Step>
          </Steps>
          <Note>
            Manual threats are preserved when you re-run AI analysis. They are not overwritten
            by the AI.
          </Note>
        </DocSection>

        <DocSection id="rerun" title="Re-running analysis">
          <P>
            If your system changes significantly, you can re-run the STRIDE analysis to get an
            updated set of threats.
          </P>
          <Steps>
            <Step number={1} title="Open the threat model">Navigate to the threat model page.</Step>
            <Step number={2} title="Click Re-run Analysis">Click the <strong>Re-run Analysis</strong> button.</Step>
            <Step number={3} title="Wait for results">The AI generates a new set of threats. Manual threats are preserved. For AI-generated threats, existing mitigation progress is carried over to threats with matching titles.</Step>
          </Steps>
          <Warning>
            Re-running analysis <strong>replaces</strong> all AI-generated threats. Download an export
            before re-running if you need a record of the previous analysis.
          </Warning>
          <Note>
            Re-running analysis requires the <strong>Security Champion</strong> role or higher.
          </Note>
        </DocSection>

        <DocSection id="comments" title="Comments & collaboration">
          <P>
            Any team member with access to a project can leave comments on a threat model to
            collaborate, ask questions, or document decisions.
          </P>
          <Steps>
            <Step number={1} title="Scroll to the Comments section">Comments are at the bottom of the threat model detail page.</Step>
            <Step number={2} title="Type your comment">Enter text in the comment box (max 2,000 characters).</Step>
            <Step number={3} title="Submit">Click <strong>Add Comment</strong>. Comments are shown in chronological order with author name and timestamp.</Step>
          </Steps>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
