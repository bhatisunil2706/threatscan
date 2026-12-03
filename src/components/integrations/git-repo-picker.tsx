"use client"

import Link from "next/link"
import { AlertTriangle, ChevronDown, ExternalLink, GitBranch, Loader2 } from "lucide-react"
import type { GitProvider, GitReposState } from "@/lib/ui/use-git-repos"

type Props = {
  git: GitReposState
  selectedRepo: string
  onSelectRepo: (slug: string, defaultBranch: string) => void
  branch: string
  onBranchChange: (branch: string) => void
  /** Adds a "none" option at the top of the list (e.g. when a whole project can be picked instead). */
  allowNone?: string
  hideBranch?: boolean
}

const selectCls =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none pr-8 dark:bg-slate-900 dark:border-slate-700"

/** Git host switcher (shown when more than one is connected), repository list and branch. */
export function GitRepoPicker({ git, selectedRepo, onSelectRepo, branch, onBranchChange, allowNone, hideBranch }: Props) {
  if (git.status === "loading") {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting connected Git hosts…
      </div>
    )
  }

  if (git.status === "none") {
    return (
      <div className="rounded-md bg-red-50 border border-red-200 p-3 space-y-2 dark:bg-red-950/30 dark:border-red-900">
        <p className="text-xs text-red-700 font-medium flex items-start gap-1.5 dark:text-red-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          No Git host connected
        </p>
        <p className="text-xs text-red-600 dark:text-red-300">
          Connect GitHub, GitLab or Bitbucket in Integrations to generate diagrams from code.
        </p>
        <Link href="/dashboard/integrations" className="inline-flex items-center gap-1 text-xs font-medium text-red-700 underline dark:text-red-300">
          Go to Integrations <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <GitProviderTabs git={git} />

      {git.status === "error" ? (
        <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300">
          <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
          {git.error}{" "}
          <Link href="/dashboard/integrations" className="underline">Check Integrations</Link>
        </div>
      ) : git.reposLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading repositories…
        </div>
      ) : git.repos.length === 0 ? (
        <p className="text-xs text-slate-500">No repositories visible to this token.</p>
      ) : (
        <div className="relative">
          <select
            aria-label="Repository"
            value={selectedRepo}
            onChange={(e) => {
              const repo = git.repos.find((r) => r.slug === e.target.value)
              onSelectRepo(e.target.value, repo?.mainBranch ?? "main")
            }}
            className={selectCls}
          >
            {allowNone !== undefined && <option value="">{allowNone}</option>}
            {git.repos.map((r) => (
              <option key={r.slug} value={r.slug}>{r.fullName}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
        </div>
      )}

      {!hideBranch && selectedRepo && git.status === "ready" && (
        <div className="flex items-center gap-2">
          <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            aria-label="Branch"
            value={branch}
            onChange={(e) => onBranchChange(e.target.value)}
            placeholder="main"
            className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-900 dark:border-slate-700"
          />
        </div>
      )}
    </div>
  )
}

/** Host switcher when several Git hosts are connected; a "From GitHub" label when only one is. */
export function GitProviderTabs({ git, onChange }: { git: GitReposState; onChange?: (p: GitProvider) => void }) {
  return (
    <>
      {git.providers.length > 1 && (
        <div role="tablist" aria-label="Git host" className="inline-flex rounded-md border border-slate-300 p-0.5 text-xs dark:border-slate-700">
          {git.providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={git.provider === p.id}
              onClick={() => { git.setProvider(p.id); onChange?.(p.id) }}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                git.provider === p.id
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      {git.providers.length === 1 && (
        <p className="text-xs text-slate-500">
          From <span className="font-medium text-slate-700 dark:text-slate-200">{git.providers[0].label}</span>
        </p>
      )}

    </>
  )
}
