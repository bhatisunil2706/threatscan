"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CheckCircle2, ExternalLink, GitBranch, Loader2, RefreshCw, AlertTriangle } from "lucide-react"

type Kind = "GITHUB" | "GITLAB"

const COPY: Record<Kind, {
  title: string
  provider: "github" | "gitlab"
  tokenLabel: string
  tokenHelp: string
  tokenUrl: string
  baseKey: "apiBase" | "baseUrl"
  baseLabel: string
  basePlaceholder: string
  scopeKey: "org" | "group"
  scopeLabel: string
  scopePlaceholder: string
  webhookPath: string
}> = {
  GITHUB: {
    title: "GitHub",
    provider: "github",
    tokenLabel: "Fine-grained personal access token",
    tokenHelp: "Repository access to the repos you want to scan. Permissions: Contents (read), Pull requests (read & write, for PR checks), Metadata (read).",
    tokenUrl: "https://github.com/settings/personal-access-tokens/new",
    baseKey: "apiBase",
    baseLabel: "API base URL (GitHub Enterprise Server only)",
    basePlaceholder: "https://github.example.com/api/v3",
    scopeKey: "org",
    scopeLabel: "Organization (optional)",
    scopePlaceholder: "my-org",
    webhookPath: "/api/webhooks/git/github",
  },
  GITLAB: {
    title: "GitLab",
    provider: "gitlab",
    tokenLabel: "Personal or group access token",
    tokenHelp: "Scopes: read_api to scan; api to post merge-request comments for PR checks.",
    tokenUrl: "https://gitlab.com/-/user_settings/personal_access_tokens",
    baseKey: "baseUrl",
    baseLabel: "Instance URL (self-managed only)",
    basePlaceholder: "https://gitlab.example.com",
    scopeKey: "group",
    scopeLabel: "Group (optional)",
    scopePlaceholder: "my-group/sub-group",
    webhookPath: "/api/webhooks/git/gitlab",
  },
}

type Integration = { id?: string; type: string; enabled: boolean; settings: Record<string, string> }

export function GitHostCard({ kind, integration, onSaved }: {
  kind: Kind
  integration?: Integration
  onSaved: (i: Integration) => void
}) {
  const c = COPY[kind]
  const fromIntegration = (i?: Integration) => ({
    token: i?.settings.token ?? "",
    base: i?.settings[c.baseKey] ?? "",
    scope: i?.settings[c.scopeKey] ?? "",
    webhookSecret: i?.settings.webhookSecret ?? "",
  })
  const [form, setForm] = useState(() => fromIntegration(integration))
  const [loadedId, setLoadedId] = useState(integration?.id)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)

  // Integrations load after first render; refill the form when a different record arrives
  if (integration?.id !== loadedId) {
    setLoadedId(integration?.id)
    setForm(fromIntegration(integration))
  }

  const saveAndTest = async () => {
    setBusy(true)
    setResult(null)
    try {
      const settings: Record<string, string> = { token: form.token }
      if (form.base) settings[c.baseKey] = form.base
      if (form.scope) settings[c.scopeKey] = form.scope
      if (form.webhookSecret) settings.webhookSecret = form.webhookSecret
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: kind, enabled: true, settings }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || "Save failed")
      onSaved(d.integration)
      const t = await fetch(`/api/integrations/git/${c.provider}/repos`)
      const td = await t.json()
      if (!t.ok) throw new Error(td.error || "Connection test failed")
      setResult({ ok: true, msg: `Connected — ${td.repos?.length ?? 0} repositories visible to this token.` })
    } catch (e) {
      setResult({ ok: false, msg: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : ""

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-slate-700" /> {c.title}
        </CardTitle>
        <CardDescription>
          Scan {c.title} repositories to fill in a threat model, and check pull requests for changes that need
          one.{" "}
          <a href={c.tokenUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-blue-600 hover:underline">
            Create a token <ExternalLink className="h-3 w-3" />
          </a>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label className="text-xs">{c.tokenLabel}</Label>
          <Input type="password" className="h-8 text-sm font-mono" value={form.token} placeholder="••••••••••••"
            onChange={(e) => setForm({ ...form, token: e.target.value })} />
          <p className="text-xs text-slate-400">{c.tokenHelp}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">{c.scopeLabel}</Label>
            <Input className="h-8 text-sm" value={form.scope} placeholder={c.scopePlaceholder}
              onChange={(e) => setForm({ ...form, scope: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{c.baseLabel}</Label>
            <Input className="h-8 text-sm" value={form.base} placeholder={c.basePlaceholder}
              onChange={(e) => setForm({ ...form, base: e.target.value })} />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Webhook secret (for pull-request checks and drift alerts)</Label>
          <Input type="password" className="h-8 text-sm font-mono" value={form.webhookSecret} placeholder="a long random string"
            onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} />
          <p className="text-xs text-slate-400">
            Add a webhook in {c.title} pointing to <code className="bg-slate-100 px-0.5 rounded">{origin}{c.webhookPath}</code> with
            this secret, for {kind === "GITHUB" ? "Pull request and Push events" : "Merge request and Push events"}.
          </p>
        </div>
        {result && (
          <div className={`flex items-start gap-2 rounded-md border p-2 text-sm ${result.ok ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>
            {result.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5" /> : <AlertTriangle className="h-4 w-4 mt-0.5" />}
            {result.msg}
          </div>
        )}
        <Button size="sm" onClick={saveAndTest} disabled={busy || !form.token}>
          {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Testing…</> : <><RefreshCw className="mr-2 h-4 w-4" />Save &amp; Test Connection</>}
        </Button>
      </CardContent>
    </Card>
  )
}
