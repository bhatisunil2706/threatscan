import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Tip, DocTable, OnThisPage, P, Code } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",  label: "Overview" },
  { id: "connect",   label: "Connect a Git host" },
  { id: "webhooks",  label: "Add the webhook" },
  { id: "link",      label: "Link a repository" },
  { id: "pr-checks", label: "Pull-request checks" },
  { id: "signals",   label: "Signals", sub: true },
  { id: "drift",     label: "Architecture drift" },
]

export default function RepositoriesDocsPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Repositories & PR checks"
          description="Link GitHub, GitLab or Bitbucket repositories to a project to get threat-model reviews flagged on pull requests and alerts when the architecture drifts."
        />

        <DocSection id="overview" title="Overview">
          <DocTable
            headers={["Feature", "Triggered by", "Result"]}
            rows={[
              ["Pull-request check", "PR / MR opened or updated", "A comment on the PR when the change needs a threat-model review; history under the project's Repositories panel"],
              ["Drift alert", "Push to the default branch (or Check now)", "The linked threat model is flagged as out of date, with the changes listed; Slack notification"],
            ]}
          />
        </DocSection>

        <DocSection id="connect" title="Connect a Git host">
          <P>Admins configure hosts under <strong>Dashboard → Integrations</strong>.</P>
          <DocTable
            headers={["Host", "Credential", "Permissions"]}
            rows={[
              ["GitHub (incl. Enterprise Server)", "Fine-grained personal access token", "Contents: read; Pull requests: read & write; Metadata: read"],
              ["GitLab (incl. self-managed)", "Personal or group access token", "read_api to scan; api to comment on merge requests"],
              ["Bitbucket Cloud", "Workspace, username and app password", "Repositories: read; Pull requests: write for comments"],
            ]}
          />
          <P>Optional fields: GitHub organisation or GitLab group (limits the repository list) and an API base URL for self-hosted servers.</P>
        </DocSection>

        <DocSection id="webhooks" title="Add the webhook">
          <Steps>
            <Step number={1} title="Set a webhook secret">Enter a long random string in the host&apos;s card and save.</Step>
            <Step number={2} title="Create the webhook in the Git host">
              Payload URL <Code>https://&lt;your-threatscan&gt;/api/webhooks/git/github</Code> (or <Code>gitlab</Code>,
              <Code> bitbucket</Code>), content type JSON, the same secret, and the events below.
            </Step>
          </Steps>
          <DocTable
            headers={["Host", "Events", "Signature"]}
            rows={[
              ["GitHub", "Pull requests, Pushes", "X-Hub-Signature-256 (HMAC-SHA256)"],
              ["GitLab", "Merge request events, Push events", "X-Gitlab-Token"],
              ["Bitbucket", "Pull request created / updated, Repository push", "X-Hub-Signature (HMAC-SHA256)"],
            ]}
          />
          <Note>Requests with a missing or wrong signature are rejected. Without a secret configured, the webhook endpoint refuses all deliveries.</Note>
        </DocSection>

        <DocSection id="link" title="Link a repository">
          <P>
            On a project&apos;s page (with no threat model selected), use <strong>Repositories → Link repository</strong>.
            Pick the host and repository, the default branch, and which threat model to flag on drift (or none
            for PR checks only). Linking takes a baseline architecture snapshot in the background.
          </P>
          <P>Project owners and Security Champions and above can link and unlink repositories.</P>
        </DocSection>

        <DocSection id="pr-checks" title="Pull-request checks">
          <P>
            For each PR revision ThreatScan reads the changed files, detects risk signals, and asks the TM
            Checker for a verdict: <strong>Required</strong>, <strong>Recommended</strong> or
            <strong> Not required</strong>. Without an AI provider, a rules-based verdict is used.
          </P>
          <P>
            It comments once per PR, then only when the verdict changes, and stays quiet when no review is
            needed. The comment lists the signals and where they were found, and links to the threat
            model&apos;s diagram.
          </P>

          <DocSubSection id="signals" title="Signals">
            <DocTable
              headers={["Signal", "Detected from"]}
              rows={[
                ["Authentication / authorization", "auth, session, permission and middleware files; JWT, OAuth, role checks in added code"],
                ["New or changed API endpoints", "routes, controllers, API folders, OpenAPI and .proto files"],
                ["Personal data", "fields such as email, phone, date of birth, address in added code or migrations"],
                ["Payments", "Stripe, card, IBAN, refund and similar"],
                ["Third-party dependency", "package manifests; new external hosts in added code"],
                ["Schema / retention / audit", "migrations, schema files, retention and audit-log code"],
                ["Privileged context", "admin and internal folders, scheduled jobs, privileged containers"],
                ["Cryptography", "encryption, hashing, signing, key handling"],
                ["Secrets / configuration", ".env files and new secret-looking variables"],
                ["Infrastructure", "Terraform, Kubernetes, Helm, Dockerfiles, CI pipelines"],
                ["LLM / ML usage", "OpenAI, Anthropic, LangChain, embeddings, vector stores"],
              ]}
            />
            <Tip>Documentation, tests and lock files are ignored; a PR that only touches them is Not required.</Tip>
          </DocSubSection>
        </DocSection>

        <DocSection id="drift" title="Architecture drift">
          <P>
            A push to the default branch rescans the repository and compares it with the previous snapshot.
            New or removed services, services that became internet-facing, new connections, new third-party
            dependencies and auth changes count as drift; new libraries alone don&apos;t.
          </P>
          <P>
            On drift, the linked threat model shows an &quot;architecture changed&quot; banner with the changes,
            and Slack is notified if configured. Updating and confirming the diagram clears the banner. Use
            <strong> Check now</strong> on the Repositories panel to compare on demand.
          </P>
        </DocSection>
      </div>
      <OnThisPage links={TOC} />
    </div>
  )
}
