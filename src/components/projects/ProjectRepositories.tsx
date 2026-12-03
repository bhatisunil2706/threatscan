"use client"

/**
 * Repositories linked to a project: pull-request checks and architecture
 * drift. Webhooks deliver events; "Check now" scans on demand.
 */

import { useCallback, useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { GitBranch, Loader2, Plus, RefreshCw, Trash2, ExternalLink, AlertTriangle } from "lucide-react"

type Check = { id: string; prNumber: number; title: string; url: string | null; verdict: string; commentUrl: string | null; createdAt: string }
type Repo = {
  id: string
  provider: string
  repo: string
  defaultBranch: string
  prChecks: boolean
  lastScannedAt: string | null
  threatModel: { id: string; name: string; staleSince: string | null } | null
  checks: Check[]
}

const VERDICT_STYLE: Record<string, string> = {
  REQUIRED: "bg-red-100 text-red-700",
  RECOMMENDED: "bg-orange-100 text-orange-700",
  NOT_REQUIRED: "bg-green-100 text-green-700",
}
const PROVIDER_LABEL: Record<string, string> = { github: "GitHub", gitlab: "GitLab", bitbucket: "Bitbucket" }

export function ProjectRepositories({ projectId, threatModels }: { projectId: string; threatModels: Array<{ id: string; name: string }> }) {
  const [repos, setRepos] = useState<Repo[]>([])
  const [providers, setProviders] = useState<Array<{ id: string; label: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ provider: "", repo: "", defaultBranch: "main", threatModelId: "" })
  const [choices, setChoices] = useState<Array<{ id: string; defaultBranch: string }>>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState("")

  const [reloadKey, setReloadKey] = useState(0)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch(`/api/projects/${projectId}/repositories`).then((x) => x.json()),
      fetch(`/api/integrations/git`).then((x) => x.json()),
    ])
      .then(([r, p]) => {
        if (cancelled) return
        setRepos(r.repositories ?? [])
        setProviders(p.providers ?? [])
      })
      .catch(() => !cancelled && setError("Could not load repositories"))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [projectId, reloadKey])

  const startAdding = async () => {
    setAdding(true)
    const provider = form.provider || providers[0]?.id || ""
    setForm((f) => ({ ...f, provider, threatModelId: f.threatModelId || threatModels[0]?.id || "" }))
    if (provider) await loadChoices(provider)
  }

  const loadChoices = async (provider: string) => {
    setChoices([])
    const res = await fetch(`/api/integrations/git/${provider}/repos`)
    const d = await res.json()
    if (res.ok) setChoices((d.repos ?? []).map((r: { id: string; defaultBranch: string }) => ({ id: r.id, defaultBranch: r.defaultBranch })))
  }

  const link = async () => {
    setBusy("link")
    setError("")
    try {
      const res = await fetch(`/api/projects/${projectId}/repositories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, threatModelId: form.threatModelId || null }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || "Could not link repository")
      setAdding(false)
      setForm((f) => ({ ...f, repo: "" }))
      setMessage("Linked. A baseline architecture scan is running in the background.")
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const checkNow = async (r: Repo) => {
    setBusy(r.id)
    setMessage("")
    setError("")
    try {
      const res = await fetch(`/api/projects/${projectId}/repositories/${r.id}/drift`, { method: "POST" })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || "Scan failed")
      setMessage(
        d.status === "baseline"
          ? `${r.repo}: baseline snapshot saved.`
          : d.status === "drift"
            ? `${r.repo}: architecture changed — ${(d.lines as string[]).join("; ")}`
            : `${r.repo}: no security-relevant architecture changes.`
      )
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const unlink = async (r: Repo) => {
    setBusy(r.id)
    await fetch(`/api/projects/${projectId}/repositories?repositoryId=${encodeURIComponent(r.id)}`, { method: "DELETE" })
    setBusy(null)
    load()
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <GitBranch className="h-4 w-4" /> Repositories
          </CardTitle>
          {!adding && providers.length > 0 && (
            <Button size="sm" variant="outline" onClick={startAdding}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Link repository
            </Button>
          )}
        </div>
        <CardDescription>
          Pull requests are checked for changes that need a threat model review, and pushes to the default branch are
          compared with the last architecture snapshot to flag an out-of-date threat model.
          {providers.length === 0 && !loading && " Connect GitHub, GitLab or Bitbucket in Integrations first."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-slate-400"><Loader2 className="inline h-4 w-4 animate-spin mr-1" />Loading…</p>}
        {error && <p className="text-sm text-red-600"><AlertTriangle className="inline h-4 w-4 mr-1" />{error}</p>}
        {message && <p className="text-sm text-slate-600">{message}</p>}

        {adding && (
          <div className="rounded-md border border-[var(--border)] p-3 space-y-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <select className="form-control text-sm" value={form.provider}
                onChange={(e) => { setForm({ ...form, provider: e.target.value, repo: "" }); loadChoices(e.target.value) }}>
                {providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <Input list="repo-choices" className="h-9 text-sm" placeholder={form.provider === "bitbucket" ? "repo-slug" : "owner/repo"}
                value={form.repo}
                onChange={(e) => {
                  const match = choices.find((c) => c.id === e.target.value)
                  setForm({ ...form, repo: e.target.value, defaultBranch: match?.defaultBranch ?? form.defaultBranch })
                }} />
              <datalist id="repo-choices">{choices.map((c) => <option key={c.id} value={c.id} />)}</datalist>
              <Input className="h-9 text-sm" placeholder="Default branch" value={form.defaultBranch}
                onChange={(e) => setForm({ ...form, defaultBranch: e.target.value })} />
              <select className="form-control text-sm" value={form.threatModelId} onChange={(e) => setForm({ ...form, threatModelId: e.target.value })}>
                <option value="">No threat model (PR checks only)</option>
                {threatModels.map((t) => <option key={t.id} value={t.id}>Flag on drift: {t.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={link} disabled={busy === "link" || !form.repo || !form.provider}>
                {busy === "link" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Link
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </div>
        )}

        {!loading && repos.length === 0 && !adding && (
          <p className="text-sm text-slate-400">No repositories linked yet.</p>
        )}

        {repos.map((r) => (
          <div key={r.id} className="rounded-md border border-[var(--border)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="font-medium">{r.repo}</span>{" "}
                <span className="text-xs text-slate-400">{PROVIDER_LABEL[r.provider] ?? r.provider} · {r.defaultBranch}</span>
                {r.threatModel && (
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${r.threatModel.staleSince ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
                    {r.threatModel.staleSince ? "Model out of date: " : "Model: "}{r.threatModel.name}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">
                  {r.lastScannedAt ? `Scanned ${new Date(r.lastScannedAt).toLocaleString()}` : "Not scanned yet"}
                </span>
                <Button size="sm" variant="outline" onClick={() => checkNow(r)} disabled={busy === r.id}>
                  {busy === r.id ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
                  Check now
                </Button>
                <button onClick={() => unlink(r)} className="text-slate-400 hover:text-red-600" title="Unlink">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            {r.checks.length > 0 && (
              <ul className="space-y-1">
                {r.checks.slice(0, 5).map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-xs">
                    <span className={`rounded px-1.5 py-0.5 font-medium ${VERDICT_STYLE[c.verdict] ?? ""}`}>{c.verdict.replace("_", " ")}</span>
                    {c.url ? (
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className="hover:underline truncate">#{c.prNumber} {c.title}</a>
                    ) : (
                      <span className="truncate">#{c.prNumber} {c.title}</span>
                    )}
                    {c.commentUrl && <a href={c.commentUrl} target="_blank" rel="noopener noreferrer" title="Comment"><ExternalLink className="h-3 w-3" /></a>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
