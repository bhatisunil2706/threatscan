import Link from "next/link"
import { Shield, FolderKanban, ShieldCheck, Plug, LayoutDashboard, Users, Cpu, BookOpen } from "lucide-react"
import { PageHeader, Note } from "@/components/docs/DocComponents"

const SECTIONS = [
  {
    href: "/docs/get-started",
    icon: <Shield className="w-5 h-5 text-blue-600" />,
    title: "Get Started",
    description: "Install, sign in, explore the demo projects and run your first threat model.",
  },
  {
    href: "/docs/projects",
    icon: <FolderKanban className="w-5 h-5 text-blue-600" />,
    title: "Projects",
    description: "Organise your systems into projects, manage statuses, and export findings.",
  },
  {
    href: "/docs/threat-modeling",
    icon: <ShieldCheck className="w-5 h-5 text-blue-600" />,
    title: "Threat Modeling",
    description: "Data-flow diagrams, STRIDE, privacy and AI engines, reading results and managing threats.",
  },
  {
    href: "/docs/tm-checker",
    icon: <BookOpen className="w-5 h-5 text-blue-600" />,
    title: "TM Checker",
    description: "Quickly assess whether a new feature or change needs a formal threat model.",
  },
  {
    href: "/docs/integrations",
    icon: <Plug className="w-5 h-5 text-blue-600" />,
    title: "Integrations",
    description: "GitHub, GitLab, Bitbucket, Jira, Slack, AI providers and SSO.",
  },
  {
    href: "/docs/dashboard",
    icon: <LayoutDashboard className="w-5 h-5 text-blue-600" />,
    title: "Dashboard & Reporting",
    description: "Understand KPI tiles, risk trend charts, STRIDE breakdowns, and the threat funnel.",
  },
  {
    href: "/docs/users-and-access",
    icon: <Users className="w-5 h-5 text-blue-600" />,
    title: "Users & Access",
    description: "Roles, scope, inviting users, and the full role capabilities reference matrix.",
  },
  {
    href: "/docs/ai-configuration",
    icon: <Cpu className="w-5 h-5 text-blue-600" />,
    title: "AI Configuration",
    description: "OpenAI, Anthropic, Copilot, Bedrock, Ollama or any OpenAI-compatible server, and what data is sent.",
  },
]

export default function DocsHome() {
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Welcome to ThreatScan"
        description="ThreatScan is an open-source threat modeling platform. Confirm a data-flow diagram of your system, analyse it for application-security, privacy and AI threats grounded in CWE, CAPEC and OWASP, and keep the model current with pull-request checks and drift alerts."
      />

      {/* What it does */}
      <section className="mb-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">What ThreatScan does</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          ThreatScan takes a description of your system — its services, connections, tech stack, data
          classification, and compliance requirements — and uses AI to produce a comprehensive STRIDE
          threat model. Each identified threat comes with a risk level, affected component, likelihood,
          impact assessment, and a recommended mitigation.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          Teams can then track each threat through to resolution: assigning owners, updating mitigation
          status, collaborating via comments, and pushing threats directly to Jira.
        </p>
        <Note>
          ThreatScan does not require any code access or repository connection. It works from
          your system description, architecture diagrams, and PRD documents.
        </Note>
      </section>

      {/* Key concepts */}
      <section className="mb-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">Key concepts</h2>
        <div className="space-y-4">
          {[
            {
              term: "STRIDE",
              def: "A threat modeling framework covering six categories: Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, and Elevation of Privilege.",
            },
            {
              term: "Project",
              def: "A container that groups all threat models for a single system or application. A project moves through statuses: Draft → In Review → Approved → Archived.",
            },
            {
              term: "Threat Model",
              def: "A versioned analysis run for a project. Each threat model captures your system inputs and stores all AI-generated threats and trust boundaries.",
            },
            {
              term: "Threat",
              def: "An individual security risk identified by the AI, categorised by STRIDE, given a risk level (Critical / High / Medium / Low), and tracked through mitigation.",
            },
            {
              term: "TM Checker",
              def: "A lightweight AI tool for developers to self-assess whether a new feature or change warrants a full threat model.",
            },
          ].map(({ term, def }) => (
            <div key={term} className="flex gap-4 p-4 border border-slate-200 dark:border-slate-700 rounded-lg">
              <dt className="w-36 flex-shrink-0 text-sm font-semibold text-slate-800 dark:text-slate-200">{term}</dt>
              <dd className="text-sm text-slate-600 dark:text-slate-400">{def}</dd>
            </div>
          ))}
        </div>
      </section>

      {/* Navigation cards */}
      <section>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">Explore the docs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SECTIONS.map(({ href, icon, title, description }) => (
            <Link
              key={href}
              href={href}
              className="group flex gap-4 p-4 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-sm transition-all"
            >
              <span className="flex-shrink-0 mt-0.5">{icon}</span>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors text-sm mb-1">
                  {title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
