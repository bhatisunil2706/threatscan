import { PageHeader, DocSection, DocSubSection, DefList, DocTable, OnThisPage, Note, P } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",  label: "Overview" },
  { id: "tiles",     label: "KPI tiles" },
  { id: "risk",      label: "Risk level cards" },
  { id: "trend",     label: "Risk trend chart" },
  { id: "stride",    label: "STRIDE breakdown" },
  { id: "funnel",    label: "Threat funnel" },
  { id: "scope",     label: "Scope & data visibility" },
]

export default function DashboardPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Dashboard & Reporting"
          description="The dashboard gives you a real-time, at-a-glance view of your organisation's threat posture — from high-level KPIs down to specific risk trends over time."
        />

        <DocSection id="overview" title="Overview">
          <P>
            The dashboard is the first page you see after logging in. It aggregates threat data
            across all projects within your scope and presents it across five visual components:
            KPI tiles, risk level cards, a risk trend chart, a STRIDE breakdown chart, and a threat
            funnel.
          </P>
          <Note>
            Dashboard data is <strong>scope-aware</strong>. Admins and Policy Managers see
            organisation-wide data. Other roles see data only for projects within their assigned scope.
            See <a href="/docs/users-and-access" className="text-blue-600 hover:underline">Users & Access</a>.
          </Note>
        </DocSection>

        <DocSection id="tiles" title="KPI tiles">
          <P>The top row of the dashboard shows four summary tiles:</P>
          <DocTable
            headers={["Tile", "What it shows"]}
            rows={[
              ["Projects",        "Total number of active projects within your scope"],
              ["Threat Models",   "Total threat model analyses that have been run"],
              ["Open Threats",    "Threats currently in Open or In Progress mitigation status"],
              ["Resolved Threats","Threats in Resolved or Accepted mitigation status"],
            ]}
          />
        </DocSection>

        <DocSection id="risk" title="Risk level cards">
          <P>
            Below the KPI tiles, four cards show the count of <strong>open</strong> (non-resolved)
            threats at each risk level: Critical, High, Medium, and Low.
          </P>
          <P>
            Each card also shows a <strong>week-over-week delta</strong> — the difference between
            the number of new threats created in the last 7 days versus the 7 days before that.
            A positive delta (↑) means more threats are being identified this week than last week;
            a negative delta (↓) means fewer.
          </P>
        </DocSection>

        <DocSection id="trend" title="Risk trend chart">
          <P>
            The area chart shows the number of threats created per week over the last 8 weeks,
            broken down by risk level (Critical, High, Medium, Low). Use this to spot trends:
          </P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1.5 ml-1">
            <li>A spike in Critical threats may indicate a new high-risk system was modelled</li>
            <li>A steady decline across all risk levels after a major effort indicates effective remediation</li>
            <li>A flat line across many weeks may indicate no new threat models have been run</li>
          </ul>
        </DocSection>

        <DocSection id="stride" title="STRIDE breakdown chart">
          <P>
            The horizontal bar chart shows how open threats are distributed across the six STRIDE
            categories. This helps security teams identify which threat types are most prevalent in
            your organisation&apos;s systems — for example, if <strong>Elevation of Privilege</strong>
            consistently dominates, it may warrant a targeted security training or architecture review.
          </P>
        </DocSection>

        <DocSection id="funnel" title="Threat funnel">
          <P>
            The funnel visualises how open threats narrow from total volume to actionable, overdue
            items:
          </P>
          <DocTable
            headers={["Stage", "Definition"]}
            rows={[
              ["Total",      "All threats ever identified across all threat models in scope"],
              ["Open",       "Threats currently in Open or In Progress status (not yet resolved)"],
              ["Prioritised","Open threats at Critical or High risk level — the most urgent items"],
              ["Overdue",    "Open threats created more than 30 days ago — items that have stalled"],
            ]}
          />
          <P>
            A healthy funnel has a large drop from <em>Open</em> to <em>Prioritised</em> (meaning most
            open threats are low/medium risk), and a very small <em>Overdue</em> count.
          </P>
        </DocSection>

        <DocSection id="scope" title="Scope & data visibility">
          <P>
            All dashboard metrics respect the logged-in user&apos;s <strong>scope</strong> setting:
          </P>
          <DocTable
            headers={["Role / Scope", "What the dashboard shows"]}
            rows={[
              ["Admin or Policy Manager",            "Organisation-wide data — all projects, all threats"],
              ["Entire organisation scope",          "Organisation-wide data (same as Admin for visibility)"],
              ["User's applications only scope",     "Only data from projects the user created or owns"],
              ["Custom scope",                       "Only data from explicitly granted projects"],
            ]}
          />
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
