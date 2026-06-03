import { PageHeader, DocSection, DocSubSection, Steps, Step, Note, Warning, DefList, DocTable, OnThisPage, P, Badge } from "@/components/docs/DocComponents"

const TOC = [
  { id: "overview",    label: "Overview" },
  { id: "create",      label: "Creating a project" },
  { id: "statuses",    label: "Project statuses" },
  { id: "edit",        label: "Editing a project" },
  { id: "watch",       label: "Watching a project" },
  { id: "export",      label: "Exporting" },
  { id: "delete",      label: "Deleting a project" },
]

export default function ProjectsPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="Projects"
          description="A project is the top-level container for a system or application. All threat models, threats, integrations, and collaborators for a system are organised within a single project."
        />

        <DocSection id="overview" title="Overview">
          <P>
            Each project has a name, description, business criticality, tags, and a status that tracks
            where it sits in your security review lifecycle. A project can have multiple threat model
            versions — for example, one per major architecture change.
          </P>
          <Note>
            Only <strong>Admins</strong> and <strong>Policy Managers</strong> can see all projects in the
            organisation. <strong>Developers</strong> and <strong>Security Champions</strong> see only
            projects within their assigned scope. See <a href="/docs/users-and-access" className="text-blue-600 hover:underline">Users & Access</a>.
          </Note>
        </DocSection>

        <DocSection id="create" title="Creating a project">
          <Steps>
            <Step number={1} title="Navigate to Projects">
              Click <strong>Projects</strong> in the left sidebar of the dashboard.
            </Step>
            <Step number={2} title="Click New Project">
              Click the <strong>New Project</strong> button in the top-right corner.
            </Step>
            <Step number={3} title="Enter project details">
              Fill in the required fields:
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li><strong>Name</strong> — A short, descriptive name for the system (e.g. &quot;Payments API&quot;).</li>
                <li><strong>Description</strong> — A brief summary of what the system does.</li>
              </ul>
            </Step>
            <Step number={4} title="Submit">
              Click <strong>Create Project</strong>. The project is created with a status of <Badge color="slate">Draft</Badge> and you are taken to its detail page.
            </Step>
          </Steps>
        </DocSection>

        <DocSection id="statuses" title="Project statuses">
          <P>Every project moves through a defined lifecycle. The current status is shown on the project card and detail page.</P>
          <DocTable
            headers={["Status", "Meaning", "Who can change it"]}
            rows={[
              [<Badge key="d" color="slate">Draft</Badge>, "Initial state. Threat modeling is in progress.", "Any non-read-only user"],
              [<Badge key="r" color="blue">In Review</Badge>, "Threat model is complete and under security review.", "Security Champion, Policy Manager, Admin"],
              [<Badge key="a" color="green">Approved</Badge>, "Security review passed. System is cleared.", "Policy Manager, Admin"],
              [<Badge key="ar" color="amber">Archived</Badge>, "System is decommissioned or no longer active.", "Policy Manager, Admin"],
            ]}
          />
          <Note>
            Changing project status does not lock the threat model. You can still add threats, update
            mitigation status, and run new analyses on an Approved or Archived project.
          </Note>
        </DocSection>

        <DocSection id="edit" title="Editing a project">
          <P>
            You can update a project&apos;s name, description, status, business criticality, and tags at any
            time from the project detail page.
          </P>
          <Steps>
            <Step number={1} title="Open the project">
              From the Projects list, click the project name to open its detail page.
            </Step>
            <Step number={2} title="Click Edit">
              Click the <strong>Edit</strong> (pencil) icon near the project title.
            </Step>
            <Step number={3} title="Make changes and save">
              Update the fields as needed and click <strong>Save</strong>.
            </Step>
          </Steps>
        </DocSection>

        <DocSection id="watch" title="Watching a project">
          <P>
            Watching a project marks it for attention. The watcher count is visible on the project card.
            In future notification integrations, watchers can receive additional alerts.
          </P>
          <Steps>
            <Step number={1} title="Open a project">
              Navigate to the project detail page.
            </Step>
            <Step number={2} title="Click the Watch button">
              Click the <strong>Watch</strong> button in the project header. The button toggles to
              <strong> Unwatch</strong> and the watcher count increments by one.
            </Step>
            <Step number={3} title="Unwatch">
              Click <strong>Unwatch</strong> to remove yourself from the watcher list.
            </Step>
          </Steps>
        </DocSection>

        <DocSection id="export" title="Exporting a project">
          <P>
            You can export the latest completed threat model for a project in two formats.
          </P>
          <DefList items={[
            { term: "JSON", def: "Full structured export including all threat fields, trust boundaries, STRIDE analysis metadata, and system inputs. Suitable for programmatic use or archiving." },
            { term: "CSV",  def: "Flat spreadsheet-friendly export of all threats with key fields (title, category, risk level, component, mitigation status). Suitable for stakeholder reporting." },
          ]} />
          <Steps>
            <Step number={1} title="Open the project detail page">
              Navigate to the project you want to export.
            </Step>
            <Step number={2} title="Click Export">
              Click the <strong>Export</strong> button in the project header area.
            </Step>
            <Step number={3} title="Select format">
              Choose <strong>JSON</strong> or <strong>CSV</strong>. The file downloads immediately.
            </Step>
          </Steps>
          <Note>
            Only the <strong>latest completed</strong> threat model is exported. If the most recent
            analysis is in <em>Analyzing</em> or <em>Failed</em> state, the previous completed version
            is used.
          </Note>
        </DocSection>

        <DocSection id="delete" title="Deleting a project">
          <Warning>
            Deleting a project is <strong>permanent and irreversible</strong>. All threat models,
            threats, comments, and integration settings for the project are deleted.
          </Warning>
          <Steps>
            <Step number={1} title="Open the Projects list">
              Click <strong>Projects</strong> in the sidebar.
            </Step>
            <Step number={2} title="Open the project actions menu">
              Find the project in the list and click the <strong>⋯</strong> (more actions) menu on its card.
            </Step>
            <Step number={3} title="Click Delete">
              Click <strong>Delete Project</strong>. A confirmation dialog appears.
            </Step>
            <Step number={4} title="Confirm deletion">
              Type the project name to confirm, then click <strong>Delete</strong>. The project is
              permanently removed.
            </Step>
          </Steps>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
