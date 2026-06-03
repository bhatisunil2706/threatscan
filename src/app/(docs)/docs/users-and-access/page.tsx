import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, DocTable, DefList, OnThisPage, P, Badge } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",    label: "Overview" },
  { id: "roles",       label: "Roles" },
  { id: "scope",       label: "Scope" },
  { id: "invite",      label: "Inviting users" },
  { id: "edit",        label: "Changing role or scope" },
  { id: "remove",      label: "Removing a user" },
  { id: "reference",   label: "Role capabilities reference" },
]

export default function UsersAndAccessPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Users & Access"
          description="Manage your team's access to ThreatScan. Each user has a role that defines what they can do, and a scope that defines which projects they can see."
        />

        <DocSection id="overview" title="Overview">
          <P>
            User permissions in ThreatScan are defined along two independent dimensions:
          </P>
          <DefList items={[
            { term: "Role",  def: "Defines the features a user can access and the actions they can perform. Roles are fixed — no mixing and matching." },
            { term: "Scope", def: "Defines which projects and their data the user can access, regardless of their role." },
          ]} />
          <Note>
            Only users with the <strong>Admin</strong> role can manage users — invite, edit, and remove.
          </Note>
        </DocSection>

        <DocSection id="roles" title="Roles">
          <P>
            ThreatScan has five predefined roles. Each role builds on the permissions of the roles
            below it.
          </P>
          <DocTable
            headers={["Role", "Level", "Capabilities"]}
            rows={[
              [<Badge key="a"  color="purple">Admin</Badge>,             "5", "Full access including user management. Can invite, edit, and remove users. Can configure global integrations and access all admin utilities."],
              [<Badge key="pm" color="green">Policy Manager</Badge>,     "4", "Full visibility across all projects (bypasses scope). Can manage integrations (Jira / Slack), push threats to Jira, view org-wide dashboard and checker history. Cannot manage users."],
              [<Badge key="sc" color="indigo">Security Champion</Badge>, "3", "Can view projects, run and re-run AI analysis, change threat risk levels, update mitigation status, assign threats, add comments, and add manual threats."],
              [<Badge key="d"  color="blue">Developer</Badge>,           "2", "Can view projects and threats within their scope. Can update mitigation status, add comments, and add manual threats. Cannot re-run analysis."],
              [<Badge key="ro" color="slate">Read Only</Badge>,          "1", "Read-only access to all pages within their scope. Cannot create, update, or delete anything."],
            ]}
          />
          <Note>
            The functional capabilities for each role are fixed. To give a user additional
            capabilities, assign them a higher role.
          </Note>
        </DocSection>

        <DocSection id="scope" title="Scope">
          <P>
            Scope determines which projects a user can see and interact with, regardless of their role.
            A Policy Manager with a narrow scope will only see data for their assigned projects.
          </P>
          <DocTable
            headers={["Scope", "What the user can access"]}
            rows={[
              ["Entire organisation", "All projects in the organisation. This is the broadest scope."],
              ["User's applications only", "Only projects the user created or is set as owner of."],
              ["Custom", "A specific list of projects explicitly granted by an Admin."],
            ]}
          />
          <Note>
            <strong>Admin</strong> and <strong>Policy Manager</strong> roles always have full
            organisation-wide visibility, regardless of scope setting. Scope is most meaningful for
            Developer and Security Champion roles.
          </Note>

          <DocSubSection id="scope-examples" title="Examples">
            <P>
              <strong>Example 1:</strong> A contractor should only see the one project they are working
              on. Set their role to <em>Developer</em> and scope to <em>Custom</em>, granting access to
              that specific project only.
            </P>
            <P>
              <strong>Example 2:</strong> A security engineer who owns several projects but not all.
              Set their role to <em>Security Champion</em> and scope to <em>User&apos;s applications only</em>.
              They will see only the projects they created or own.
            </P>
            <P>
              <strong>Example 3:</strong> A CISO who needs visibility across the entire organisation
              but should not be able to manage users. Set their role to <em>Policy Manager</em> with
              <em> Entire organisation</em> scope.
            </P>
          </DocSubSection>
        </DocSection>

        <DocSection id="invite" title="Inviting users">
          <Note>Only <strong>Admins</strong> can invite users.</Note>
          <Steps>
            <Step number={1} title="Go to the Users page">
              In the left sidebar, click <strong>Users</strong> (visible only to Admins).
            </Step>
            <Step number={2} title="Click Invite Users">
              Click the <strong>Invite Users</strong> button in the top-right corner.
            </Step>
            <Step number={3} title="Enter email addresses">
              Enter one or more email addresses. To invite multiple users at once, press
              <strong> Enter</strong> between addresses or paste a comma-separated list.
            </Step>
            <Step number={4} title="Assign a role">
              Select the role from the <strong>Assign role</strong> dropdown. All users in this
              batch will receive the same role.
            </Step>
            <Step number={5} title="Set scope">
              Choose the scope. If you select <strong>Custom</strong>, a project picker appears —
              select the specific projects to grant access to.
            </Step>
            <Step number={6} title="Click Invite">
              Click <strong>Invite</strong>. User accounts are created immediately. A temporary
              password is generated and displayed <strong>once</strong> — share it with the user
              securely.
            </Step>
          </Steps>
          <Warning>
            The temporary password is shown <strong>only once</strong> after the invite is created
            and is not stored in the UI. Record it and share it with the user via a secure channel.
            The user will be required to change it on first login.
          </Warning>
          <Note>
            To invite groups with different roles or scopes, run the invite flow separately for
            each role/scope combination.
          </Note>
        </DocSection>

        <DocSection id="edit" title="Changing a user's role or scope">
          <Steps>
            <Step number={1} title="Go to the Users page">Click <strong>Users</strong> in the sidebar.</Step>
            <Step number={2} title="Find the user">Locate the user in the table.</Step>
            <Step number={3} title="Click Actions → Edit user">Click the <strong>⋯</strong> actions menu on the user&apos;s row and select <strong>Edit user</strong>.</Step>
            <Step number={4} title="Update role and/or scope">Change the role or scope as needed. For Custom scope, update the project list.</Step>
            <Step number={5} title="Save">Click <strong>Save</strong>. Changes take effect on the user&apos;s next page load.</Step>
          </Steps>
          <Warning>
            You cannot demote the last remaining <strong>Admin</strong> to a lower role. ThreatScan
            requires at least one Admin at all times.
          </Warning>
        </DocSection>

        <DocSection id="remove" title="Removing a user">
          <Warning>
            Removing a user revokes their access immediately. Any threats they are assigned to will
            retain the assignment record but the user will no longer be able to log in.
          </Warning>
          <Steps>
            <Step number={1} title="Go to the Users page">Click <strong>Users</strong> in the sidebar.</Step>
            <Step number={2} title="Open actions for the user">Click the <strong>⋯</strong> menu on the user&apos;s row.</Step>
            <Step number={3} title="Click Remove user">Select <strong>Remove user</strong> from the menu.</Step>
            <Step number={4} title="Confirm">Confirm the removal in the dialog. The user is removed immediately.</Step>
          </Steps>
        </DocSection>

        <DocSection id="reference" title="Role capabilities reference">
          <DocTable
            headers={["Capability", "Read Only", "Developer", "Security Champion", "Policy Manager", "Admin"]}
            rows={[
              ["View projects (within scope)",         "✓", "✓", "✓", "✓ (all)", "✓ (all)"],
              ["Create project",                       "—", "✓", "✓", "✓", "✓"],
              ["Edit / delete project",                "—", "✓", "✓", "✓", "✓"],
              ["Create threat model",                  "—", "✓", "✓", "✓", "✓"],
              ["Re-run AI analysis",                   "—", "—", "✓", "✓", "✓"],
              ["Change threat risk level",             "—", "—", "✓", "✓", "✓"],
              ["Update mitigation status",             "—", "✓", "✓", "✓", "✓"],
              ["Assign threats",                       "—", "✓", "✓", "✓", "✓"],
              ["Add manual threats",                   "—", "✓", "✓", "✓", "✓"],
              ["Add comments",                         "—", "✓", "✓", "✓", "✓"],
              ["Export project (JSON / CSV)",          "—", "✓", "✓", "✓", "✓"],
              ["Push threat to Jira",                  "—", "—", "—", "✓", "✓"],
              ["Configure integrations",               "—", "—", "—", "✓", "✓"],
              ["View org-wide dashboard & stats",      "—", "—", "—", "✓", "✓"],
              ["View all checker history",             "—", "—", "—", "✓", "✓"],
              ["Invite / edit / remove users",         "—", "—", "—", "—", "✓"],
              ["Recover stuck analyses",               "—", "—", "—", "—", "✓"],
            ]}
          />
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
