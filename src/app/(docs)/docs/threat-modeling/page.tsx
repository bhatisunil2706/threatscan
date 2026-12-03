import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, Tip, DocTable, OnThisPage, P, Code } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",         label: "Overview" },
  { id: "wizard",           label: "Describe the system" },
  { id: "diagram",          label: "Review the data-flow diagram" },
  { id: "diagram-elements", label: "Elements, zones and flows", sub: true },
  { id: "diagram-tags",     label: "Tags", sub: true },
  { id: "diagram-import",   label: "Importing IaC and APIs", sub: true },
  { id: "engines",          label: "Analysis engines" },
  { id: "how-analysis",     label: "How analysis works" },
  { id: "results",          label: "Reading the results" },
  { id: "managing",         label: "Managing threats" },
  { id: "rerun",            label: "Re-running analysis" },
  { id: "exports",          label: "Exports" },
  { id: "drift",            label: "Out-of-date models" },
]

export default function ThreatModelingPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Threat Modeling"
          description="Describe your system, confirm its data-flow diagram, and analyse it for application-security, privacy and AI threats. Then track every threat to resolution."
        />

        <DocSection id="overview" title="Overview">
          <P>
            A threat model belongs to a project; a project can have several versions as the architecture
            evolves. Every threat model has a <strong>data-flow diagram</strong> (DFD), and analysis runs against
            that diagram element by element, so findings are tied to a specific process, data store,
            external entity or flow.
          </P>
          <Steps>
            <Step number={1} title="Describe the system">Use the wizard, a requirements document, a repository scan or an import.</Step>
            <Step number={2} title="Review the diagram">ThreatScan drafts a DFD; correct it and confirm it.</Step>
            <Step number={3} title="Analyse">Choose engines; the library and the AI produce threats.</Step>
            <Step number={4} title="Act and keep it current">Assign, mitigate, export; PR checks and drift alerts tell you when to revisit.</Step>
          </Steps>
          <Note>
            Developers and above can create threat models. Re-running analysis is open to the threat model&apos;s
            author, the project owner and Security Champions and above. Read-only users can view everything.
          </Note>
        </DocSection>

        <DocSection id="wizard" title="Describe the system">
          <P>
            Open a project and click <strong>New Threat Model</strong>. The wizard collects the system
            description, services and how they connect, tech stack, data classification, user roles, external
            dependencies, compliance requirements and deployment details. You can speed it up with:
          </P>
          <DocTable
            headers={["Shortcut", "What it does"]}
            rows={[
              ["Scan Repo", "Reads a GitHub, GitLab or Bitbucket repository and suggests services, connections, tech stack and auth"],
              ["AI Suggest", "Proposes services and connections from the system description"],
              ["Import YAML/JSON", "Loads a saved topology"],
              ["PRD upload", "Adds a requirements document (PDF) as context for the analysis"],
              ["Architecture image", "Attaches a diagram for reference"],
            ]}
          />
          <P>
            Submitting the wizard creates the threat model, drafts its diagram and runs a first STRIDE
            analysis on the draft so you see results straight away.
          </P>
        </DocSection>

        <DocSection id="diagram" title="Review the data-flow diagram">
          <P>
            Click <strong>Review data-flow diagram</strong> on the threat model. The draft is built from your
            inputs: users on the internet, internet-facing services at the edge, internal services and data
            stores inside, third parties on the right. Fix anything that is wrong. Analysis is only as good as
            this diagram.
          </P>

          <DocSubSection id="diagram-elements" title="Elements, zones and flows">
            <DocTable
              headers={["Item", "Meaning", "How to edit"]}
              rows={[
                ["Process", "Code that runs: APIs, workers, frontends", "Add element → Process"],
                ["Data store", "Databases, caches, buckets, queues, logs", "Add element → Data store"],
                ["External entity", "People and systems you don't control", "Add element → External"],
                ["Data flow", "What moves between two elements", "Drag from an element's right edge to another"],
                ["Trust zone", "Internet, edge, internal, third parties, or your own", "Trust zones panel; set Untrusted / Partly trusted / Trusted"],
              ]}
            />
            <P>
              Select an element to set its zone, whether it is reachable from the internet, how it
              authenticates, and what it does. Select a flow to set what moves, the protocol, data classes
              (e.g. <Code>PII</Code>, <Code>Credentials</Code>, <Code>Financial</Code>), and whether it is
              encrypted and authenticated. Dashed amber flows cross a trust boundary; red flows are
              unencrypted or unauthenticated.
            </P>
            <P>
              <strong>Save draft</strong> keeps your edits. <strong>Confirm &amp; analyse</strong> marks the
              diagram as reviewed and runs the selected engines. Editing a confirmed diagram clears the
              confirmation until you confirm it again.
            </P>
          </DocSubSection>

          <DocSubSection id="diagram-tags" title="Tags">
            <P>Tags tell the engines what an element is, and decide which privacy and AI checks apply:</P>
            <DocTable
              headers={["Tag", "Use for", "Enables"]}
              rows={[
                ["pii", "Stores or processes personal data", "Privacy (LINDDUN) checks; GDPR compliance tags"],
                ["payment", "Card or payment data", "PCI DSS compliance tags; higher impact"],
                ["llm / agent", "Calls an LLM / an LLM that can take actions", "AI checks: prompt injection, excessive agency, …"],
                ["model / training-data", "Hosts or trains an ML model / its dataset", "Poisoning, supply chain, model theft"],
                ["vector-store", "Embeddings or RAG index", "Cross-tenant leakage and RAG poisoning"],
                ["auth, admin, secrets, logging, queue, api, web, mobile, third-party", "What the element does", "Sharper STRIDE checks and scoring"],
              ]}
            />
            <Tip>Drafts add tags automatically from names and descriptions (e.g. &quot;Claude&quot;, &quot;Qdrant&quot;, &quot;customer records&quot;). Check them, especially <Code>pii</Code>.</Tip>
          </DocSubSection>

          <DocSubSection id="diagram-import" title="Importing IaC and API definitions">
            <P>
              Click <strong>Import</strong> on the diagram page and paste or upload a file. New elements and
              flows are merged into the diagram (matching names are combined) and the diagram is left
              unconfirmed for review.
            </P>
            <DocTable
              headers={["Format", "What is extracted"]}
              rows={[
                ["Terraform (.tf)", "Load balancers, gateways, compute, databases, buckets, caches, queues, secrets, logs, AI services; public exposure; references between resources become flows"],
                ["Kubernetes YAML", "Deployments and StatefulSets, Services and Ingresses (exposure, TLS), and flows from environment variables that name another Service"],
                ["OpenAPI 2/3", "The API, its security schemes, operations without security, and personal/credential/payment fields in schemas"],
              ]}
            />
          </DocSubSection>
        </DocSection>

        <DocSection id="engines" title="Analysis engines">
          <P>Choose engines in the <strong>Analysis engines</strong> panel on the diagram page.</P>
          <DocTable
            headers={["Engine", "Covers", "Applies to"]}
            rows={[
              ["Application security (STRIDE)", "Spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege", "Every element, per the STRIDE-per-element chart"],
              ["Privacy (LINDDUN)", "Linking, identifying, non-repudiation, detecting, data disclosure, unawareness & unintervenability, non-compliance", "Only where personal data is present (pii tag or PII data classes)"],
              ["AI security", "OWASP Top 10 for LLM Applications 2025 and MITRE ATLAS techniques", "Elements tagged llm, agent, model, training-data or vector-store"],
            ]}
          />
          <Note>If an engine produces nothing, the diagram doesn&apos;t mark the relevant elements. Add the tags or data classes and run again.</Note>
        </DocSection>

        <DocSection id="how-analysis" title="How analysis works">
          <Steps>
            <Step number={1} title="Candidates from the threat library">
              Each library pattern is checked against every element it applies to. Likelihood and impact start
              from the pattern and move one step for relevant evidence: an unencrypted flow, a missing
              authentication method, personal or payment data. This step is deterministic.
            </Step>
            <Step number={2} title="AI review">
              The AI receives the system description, the confirmed diagram and the candidates in batches.
              It rejects candidates the diagram rules out, makes the rest specific to your system, and may add
              a few threats the library missed. Output is schema-checked; references always come from the
              library, never from the model.
            </Step>
            <Step number={3} title="Save without losing work">
              Each threat has a fingerprint (pattern + element). Re-runs update matching threats in place and
              keep their status, notes, assignee and Jira link.
            </Step>
          </Steps>
          <Tip>
            With no AI provider connected, analysis can run in <strong>library mode</strong>: the candidates
            are kept as they are. It&apos;s also what the demo seed uses.
          </Tip>
        </DocSection>

        <DocSection id="results" title="Reading the results">
          <DocTable
            headers={["Field", "Meaning"]}
            rows={[
              ["Engine · category", "e.g. Privacy · Data disclosure, AI · LLM01 Prompt injection; plain STRIDE category for security threats"],
              ["Element", "The diagram element or flow the threat applies to"],
              ["Severity", "Critical / High / Medium / Low from likelihood × impact (High+High = Critical)"],
              ["CWE / CAPEC", "Weakness and attack-pattern references; click to open MITRE's page"],
              ["Mitigation", "What to change, specific to your stack after AI review"],
              ["Compliance", "Mapped controls (PCI DSS, GDPR, ISO 27001, NIST CSF, SOC 2); filter on the Issues page"],
            ]}
          />
          <P>
            The <strong>System risk</strong> badge (0–100) summarises open and in-progress threats weighted by
            severity: one open critical ≈ 12, a backlog of twenty ≈ 92. Resolving or accepting threats lowers it.
          </P>
        </DocSection>

        <DocSection id="managing" title="Managing threats">
          <DocTable
            headers={["Status", "Use when"]}
            rows={[
              ["Open", "Not started"],
              ["In progress", "Someone is working on the mitigation"],
              ["Resolved", "Mitigated and verified"],
              ["Accepted", "Risk knowingly accepted (add a note why)"],
            ]}
          />
          <P>
            Assign threats, add notes, push them to Jira, and discuss the model in the
            <strong> Comments</strong> tab. <strong>Add Threat</strong> records a threat the analysis missed;
            manual threats are never changed or removed by re-runs.
          </P>
        </DocSection>

        <DocSection id="rerun" title="Re-running analysis">
          <P>
            Run again after changing the diagram (<strong>Confirm &amp; analyse</strong>) or the form
            (<strong>Edit &amp; Re-run</strong>). Threats that no longer apply are removed only if nobody has
            touched them (still open, unassigned, not in Jira); otherwise they stay for you to decide.
          </P>
          <Warning>Pattern-based threats are matched across runs; threats the AI added on its own are matched by title, so a reworded one can appear as new.</Warning>
        </DocSection>

        <DocSection id="exports" title="Exports">
          <DocTable
            headers={["Export", "Use"]}
            rows={[
              ["PDF: detailed, executive, trends", "Reports for reviewers and leadership"],
              ["CSV", "Spreadsheets and other tools"],
              ["Threat model JSON", "Diagram, threats, CWE/CAPEC and compliance mapping in one document"],
              ["AGENTS.md, CLAUDE.md, Cursor rule, Copilot instructions", "Open mitigations as rules for AI coding agents, so generated code follows the threat model"],
            ]}
          />
        </DocSection>

        <DocSection id="drift" title="Out-of-date models">
          <P>
            When a linked repository&apos;s architecture changes (new services, newly public services, new
            connections or third-party dependencies), the threat model shows an
            <strong> &quot;architecture changed&quot;</strong> banner listing the changes. Update the diagram and
            confirm it to clear the banner. See <a className="text-blue-600 hover:underline" href="/docs/repositories">Repositories &amp; PR checks</a>.
          </P>
        </DocSection>
      </div>
      <OnThisPage links={TOC} />
    </div>
  )
}
