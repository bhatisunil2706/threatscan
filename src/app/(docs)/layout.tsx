"use client"

import Link from "next/link"
import { LogoMark } from "@/components/brand/Logo"
import { usePathname } from "next/navigation"
import { ExternalLink } from "lucide-react"

const NAV = [
  { href: "/docs",                    label: "Welcome" },
  { href: "/docs/get-started",        label: "Get Started" },
  { href: "/docs/projects",           label: "Projects" },
  { href: "/docs/threat-modeling",    label: "Threat Modeling" },
  { href: "/docs/repositories",       label: "Repositories & PR Checks" },
  { href: "/docs/tm-checker",         label: "TM Checker" },
  { href: "/docs/integrations",       label: "Integrations" },
  { href: "/docs/dashboard",          label: "Dashboard & Reporting" },
  { href: "/docs/users-and-access",   label: "Users & Access" },
  { href: "/docs/ai-configuration",   label: "AI Configuration" },
  { href: "/docs/admin-reference",    label: "Admin Reference" },
]

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 flex flex-col">

      {/* ── Top header ── */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
        <div className="max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/docs" className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-lg">
            <LogoMark className="w-6 h-6 dark:hidden" />
            <LogoMark tone="dark" className="w-6 h-6 hidden dark:block" />
            ThreatScan <span className="text-slate-400 font-normal text-sm ml-1">Docs</span>
          </Link>
          <Link
            href="/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg transition-colors"
          >
            Open Dashboard
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <div className="flex flex-1 max-w-screen-xl mx-auto w-full">

        {/* ── Left sidebar ── */}
        <aside className="hidden md:flex flex-col w-60 flex-shrink-0 border-r border-slate-200 dark:border-slate-800 py-8 pr-4 pl-4 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3 px-2">
            Documentation
          </p>
          <nav className="space-y-0.5">
            {NAV.map(({ href, label }) => {
              const exact = href === "/docs"
              const active = exact ? pathname === href : pathname.startsWith(href)
              return (
                <Link
                  key={href}
                  href={href}
                  className={`block text-sm px-3 py-2 rounded-lg transition-colors ${
                    active
                      ? "bg-blue-600 text-white font-medium"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {label}
                </Link>
              )
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-slate-200 dark:border-slate-800">
            <Link
              href="/dashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors px-2"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Back to Dashboard
            </Link>
          </div>
        </aside>

        {/* ── Main content ── */}
        <main className="flex-1 min-w-0 px-8 py-10">
          {children}
        </main>

      </div>
    </div>
  )
}
