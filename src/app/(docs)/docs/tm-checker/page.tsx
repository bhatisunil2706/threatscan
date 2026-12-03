import { PageHeader, DocSection, Steps, Step, Note, Tip, DocTable, DefList, OnThisPage, P, Badge } from "@/components/docs/DocComponents"

const TOC = [
  { id: "what-is",   label: "What is the TM Checker?" },
  { id: "when",      label: "When to use it" },
  { id: "run",       label: "Running a check" },
  { id: "verdicts",  label: "Understanding verdicts" },
  { id: "history",   label: "Viewing history" },
]

export default function TmCheckerPage() {
  return (
    <div className="flex gap-8 max-w-4xl">
      <div className="flex-1 min-w-0">
        <PageHeader
          title="TM Checker"
          description="A lightweight AI tool that helps developers quickly assess whether a new feature or change warrants a full threat model — before design work begins."
        />

        <DocSection id="what-is" title="What is the TM Checker?">
          <P>
            The TM Checker (Threat Model Necessity Checker) is a self-service tool for developers.
            Instead of running a full threat-model analysis, you describe a proposed feature or change and
            select relevant risk signals. The AI returns a verdict in seconds — along with its
            reasoning and suggested STRIDE categories to focus on if a full threat model is needed.
          </P>
          <P>
            All check results are saved so that security teams can review which features were assessed
            and what verdict was given.
          </P>
        </DocSection>

        <DocSection id="when" title="When to use it">
          <P>Use the TM Checker at the <strong>start of a design or sprint planning session</strong> when:</P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1.5 ml-1 mb-4">
            <li>A new feature is being scoped and you are unsure if it introduces security risk</li>
            <li>A developer wants a quick second opinion before raising a full threat model request</li>
            <li>A security team wants to triage incoming feature requests for security review priority</li>
          </ul>
          <Note>
            The TM Checker is a <strong>signal tool</strong>, not a replacement for full threat modeling.
            A verdict of <Badge color="green">Not Required</Badge> means the feature has low inherent
            risk based on your description — it does not mean no security consideration is needed.
          </Note>
        </DocSection>

        <DocSection id="run" title="Running a check">
          <Steps>
            <Step number={1} title="Go to TM Checker">
              Click <strong>TM Checker</strong> in the left sidebar of the dashboard.
            </Step>
            <Step number={2} title="Enter Feature Name">
              Enter a short name for the feature or change (e.g. &quot;Add OAuth2 SSO login&quot;).
            </Step>
            <Step number={3} title="Enter Description">
              Describe what the feature does, what data it touches, and any integration with external
              systems. Minimum 10 characters — more detail gives a better verdict.
            </Step>
            <Step number={4} title="Select Risk Signals">
              Check any of the pre-defined risk signals that apply to your feature. These help the
              AI focus on the right threat categories.
            </Step>
            <Step number={5} title="Link to a project (optional)">
              Optionally associate this check with an existing project. This makes the check
              visible in the project&apos;s history and helps security teams track coverage.
            </Step>
            <Step number={6} title="Click Check">
              Click <strong>Run Check</strong>. The result appears within a few seconds.
            </Step>
          </Steps>
          <Tip>
            If you are unsure which risk signals to select, check all that might apply. The AI
            uses them as hints, not hard rules.
          </Tip>
        </DocSection>

        <DocSection id="verdicts" title="Understanding verdicts">
          <P>The TM Checker returns one of three verdicts:</P>
          <DocTable
            headers={["Verdict", "Meaning", "Recommended action"]}
            rows={[
              [<Badge key="r" color="red">Required</Badge>,     "The feature introduces significant security risk. A full threat model should be completed before implementation.", "Raise a threat model request for this feature. Assign to a Security Champion or schedule a threat modeling session."],
              [<Badge key="rec" color="amber">Recommended</Badge>, "The feature has some risk indicators. A threat model is advisable but may not be strictly required.", "Consider creating a threat model, especially if the feature touches authentication, authorisation, or sensitive data."],
              [<Badge key="n" color="green">Not Required</Badge>,   "The feature appears low-risk based on the description and signals provided.", "Proceed with standard secure development practices. Revisit if the feature scope changes."],
            ]}
          />
          <P>
            Each verdict includes:
          </P>
          <ul className="list-disc list-inside text-sm text-slate-600 dark:text-slate-400 space-y-1 ml-1">
            <li><strong>Reasons</strong> — the AI&apos;s specific rationale for the verdict</li>
            <li><strong>Detected risk signals</strong> — signals the AI identified from your description</li>
            <li><strong>Suggested STRIDE categories</strong> — which categories to focus on if a full threat model is created</li>
          </ul>
        </DocSection>

        <DocSection id="history" title="Viewing check history">
          <P>
            All past checks are shown in the history table below the check form.
          </P>
          <DefList items={[
            { term: "Your checks",       def: "Developers see their own past checks by default." },
            { term: "Project checks",    def: "If you filter by project, you see all checks linked to that project (regardless of who ran them), provided you have access to that project." },
            { term: "Admin / Policy Manager", def: "See all checks across the organisation." },
          ]} />
          <P>
            Each history entry shows the feature name, verdict badge, who ran the check, when it
            was run, and which project it was linked to (if any). Click an entry to expand the full
            reasons and risk signals.
          </P>
        </DocSection>
      </div>

      <OnThisPage links={TOC} />
    </div>
  )
}
