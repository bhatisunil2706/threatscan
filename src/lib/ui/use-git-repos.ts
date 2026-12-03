"use client"

/**
 * Detects the connected Git hosts (GitHub, GitLab, Bitbucket), picks one,
 * and loads its repositories. Used by the diagram generators.
 */

import { useEffect, useRef, useState } from "react"

export type GitProvider = "github" | "gitlab" | "bitbucket"
export type GitRepoOption = { slug: string; fullName: string; mainBranch: string }

export type GitReposState = {
  /** loading: still detecting; none: no host connected; ready: repos loaded; error: listing failed */
  status: "loading" | "none" | "ready" | "error"
  providers: Array<{ id: GitProvider; label: string }>
  provider: GitProvider | null
  setProvider: (p: GitProvider) => void
  repos: GitRepoOption[]
  reposLoading: boolean
  error: string
}

const PREF_KEY = "threatscan:git-provider"

function savedPreference(): string | null {
  try {
    return window.localStorage.getItem(PREF_KEY)
  } catch {
    return null
  }
}

type Loaded = { provider: GitProvider; repos: GitRepoOption[]; error: string }

/** onRepos runs each time a host's repository list arrives (e.g. to preselect the first one). */
export function useGitRepos(onRepos?: (repos: GitRepoOption[]) => void): GitReposState {
  const [providers, setProviders] = useState<Array<{ id: GitProvider; label: string }>>([])
  const [provider, setProviderState] = useState<GitProvider | null>(null)
  const [detecting, setDetecting] = useState(true)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const onReposRef = useRef(onRepos)
  useEffect(() => {
    onReposRef.current = onRepos
  })

  // 1. Detect connected hosts; prefer the last one the user picked.
  useEffect(() => {
    fetch("/api/integrations/git")
      .then((r) => (r.ok ? r.json() : { providers: [] }))
      .then((d: { providers?: Array<{ id: GitProvider; label: string }> }) => {
        const list = d.providers ?? []
        setProviders(list)
        const pref = savedPreference()
        setProviderState(list.find((p) => p.id === pref)?.id ?? list[0]?.id ?? null)
      })
      .catch(() => setProviders([]))
      .finally(() => setDetecting(false))
  }, [])

  // 2. Load repositories for the selected host (state changes only when the request settles).
  useEffect(() => {
    if (!provider) return
    let cancelled = false
    fetch(`/api/integrations/git/${provider}/repos`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error || "Failed to list repositories")
        return d as { legacy?: GitRepoOption[] }
      })
      .then((d) => {
        if (cancelled) return
        const repos = (d.legacy ?? []).map((r) => ({ ...r, mainBranch: r.mainBranch || "main" }))
        setLoaded({ provider, repos, error: "" })
        onReposRef.current?.(repos)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setLoaded({ provider, repos: [], error: err.message })
        onReposRef.current?.([])
      })
    return () => {
      cancelled = true
    }
  }, [provider])

  const current = loaded && loaded.provider === provider ? loaded : null
  const repos = current?.repos ?? []
  const error = current?.error ?? ""
  const reposLoading = provider !== null && current === null

  const setProvider = (p: GitProvider) => {
    setProviderState(p)
    try {
      window.localStorage.setItem(PREF_KEY, p)
    } catch {
      /* storage unavailable: the choice just isn't remembered */
    }
  }

  const status: GitReposState["status"] = detecting
    ? "loading"
    : providers.length === 0
      ? "none"
      : error
        ? "error"
        : "ready"

  return { status, providers, provider, setProvider, repos, reposLoading, error }
}
