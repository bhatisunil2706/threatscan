"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { GitHostCard } from "@/components/integrations/GitHostCard"
import {
  Plug, MessageSquare, CheckCircle2, Loader2, Shield, ExternalLink,
  Brain, KeyRound, Lock, AlertTriangle, RefreshCw, X, ChevronDown, GitBranch,
} from "lucide-react"

type Integration = {
  id: string
  type: "JIRA" | "SLACK" | "AI_PROVIDER" | "SSO" | "BITBUCKET" | "GITHUB" | "GITLAB"
  enabled: boolean
  settings: Record<string, string>
}

type LiveAiProvider = {
  active: string | null
  model: string | null
}

const AI_PROVIDERS = [
  { value: "openai",            label: "OpenAI",            hint: "sk-...",       keyless: false, needsBase: false, needsRegion: false, basePlaceholder: "" },
  { value: "anthropic",         label: "Anthropic",         hint: "sk-ant-...",   keyless: false, needsBase: false, needsRegion: false, basePlaceholder: "" },
  { value: "github-copilot",    label: "GitHub Copilot",    hint: "ghu_...",      keyless: false, needsBase: false, needsRegion: false, basePlaceholder: "" },
  { value: "ollama",            label: "Ollama (local)",    hint: "not needed",   keyless: true,  needsBase: true,  needsRegion: false, basePlaceholder: "http://ollama:11434" },
  { value: "openai-compatible", label: "OpenAI-compatible", hint: "if required",  keyless: true,  needsBase: true,  needsRegion: false, basePlaceholder: "https://llm.internal.example/v1" },
  { value: "bedrock",           label: "Amazon Bedrock",    hint: "not needed",   keyless: true,  needsBase: false, needsRegion: true,  basePlaceholder: "" },
] as const

const SSO_PROVIDERS = [
  { value: "google",    label: "Google Workspace",  needsIssuer: false, needsTenant: false },
  { value: "okta",      label: "Okta",              needsIssuer: true,  needsTenant: false },
  { value: "azure-ad",  label: "Microsoft Azure AD", needsIssuer: false, needsTenant: true  },
  { value: "oidc",      label: "Generic OIDC",       needsIssuer: true,  needsTenant: false },
] as const

type SsoProvider = typeof SSO_PROVIDERS[number]["value"]
type AiProvider  = typeof AI_PROVIDERS[number]["value"]
type AiForm = { provider: AiProvider; apiKey: string; model: string; baseURL: string; region: string }

function StatusBadge({ integration }: { integration?: Integration }) {
  if (!integration) return <Badge variant="secondary">Not configured</Badge>
  if (integration.enabled) return <Badge className="bg-green-100 text-green-700 border-green-200">Connected</Badge>
  return <Badge variant="outline" className="text-slate-500">Disabled</Badge>
}

export default function IntegrationsPage() {
  const [userRole, setUserRole]         = useState<string | null>(null)
  const [roleLoading, setRoleLoading]   = useState(true)
  const [integrations, setIntegrations] = useState<Integration[]>([])
  const [loading, setLoading]           = useState(true)
  const [saving, setSaving]             = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)
  const [testingSlack, setTestingSlack] = useState(false)
  const [testResult, setTestResult]     = useState<{ type: string; ok: boolean; msg: string } | null>(null)
  const [liveAi, setLiveAi]             = useState<LiveAiProvider | null>(null)

  // --- form state ---
  const [jiraForm,  setJiraForm]  = useState({ jiraUrl: "", projectKey: "", email: "", apiToken: "" })
  const [slackForm, setSlackForm] = useState({ webhookUrl: "" })
  const [aiForm,    setAiForm]    = useState<AiForm>({
    provider: "openai", apiKey: "", model: "", baseURL: "", region: "",
  })
  const [ssoForm, setSsoForm] = useState<{
    provider: SsoProvider; clientId: string; clientSecret: string; issuerUrl: string; tenantId: string
  }>({ provider: "google", clientId: "", clientSecret: "", issuerUrl: "", tenantId: "" })
  const [bbForm, setBbForm] = useState({ workspace: "", username: "", appPassword: "" })
  const [testingBb, setTestingBb] = useState(false)

  // Fetch role first
  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setUserRole(d.globalRole ?? null))
      .catch(() => setUserRole(null))
      .finally(() => setRoleLoading(false))
  }, [])

  // Fetch integrations only if admin
  useEffect(() => {
    if (userRole !== "ADMIN") return
    Promise.all([
      fetch("/api/integrations").then((r) => r.json()),
      fetch("/api/ai-providers").then((r) => r.json()),
    ]).then(([intData, aiData]) => {
        const list: Integration[] = intData.integrations || []
        setIntegrations(list)
        setLiveAi(aiData)

        const jira = list.find((i) => i.type === "JIRA")
        const slack = list.find((i) => i.type === "SLACK")
        const ai   = list.find((i) => i.type === "AI_PROVIDER")
        const sso  = list.find((i) => i.type === "SSO")
        const bb   = list.find((i) => i.type === "BITBUCKET")

        if (jira?.settings) setJiraForm({
          jiraUrl: jira.settings.jiraUrl || "", projectKey: jira.settings.projectKey || "",
          email: jira.settings.email || "", apiToken: jira.settings.apiToken || "",
        })
        if (slack?.settings) setSlackForm({ webhookUrl: slack.settings.webhookUrl || "" })
        if (ai?.settings) {
          setAiForm({
            provider: (ai.settings.provider as AiProvider) || "openai",
            apiKey:   ai.settings.apiKey || "",
            model:    ai.settings.model || "",
            baseURL:  ai.settings.baseURL || "",
            region:   ai.settings.region || "",
          })
        }
        if (sso?.settings) setSsoForm({
          provider:     (sso.settings.provider as SsoProvider) || "google",
          clientId:     sso.settings.clientId || "",
          clientSecret: sso.settings.clientSecret || "",
          issuerUrl:    sso.settings.issuerUrl || "",
          tenantId:     sso.settings.tenantId || "",
        })
        if (bb?.settings) setBbForm({
          workspace:   bb.settings.workspace || "",
          username:    bb.settings.username || "",
          appPassword: bb.settings.appPassword || "",
        })
      })
      .finally(() => setLoading(false))
  }, [userRole])

  const saveIntegration = async (type: "JIRA" | "SLACK" | "AI_PROVIDER" | "SSO" | "BITBUCKET") => {
    setSaving(type)
    setTestResult(null)
    try {
      const settings =
        type === "JIRA"        ? jiraForm  :
        type === "SLACK"       ? slackForm :
        type === "AI_PROVIDER" ? aiForm    :
        type === "BITBUCKET"   ? bbForm    : ssoForm

      const res  = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, enabled: true, settings }),
      })
      const data = await res.json()
      if (res.ok) {
        setIntegrations((prev) => {
          const exists = prev.find((i) => i.type === type)
          if (exists) return prev.map((i) => i.type === type ? data.integration : i)
          return [...prev, data.integration]
        })
        setTestResult({ type, ok: true, msg: "Settings saved successfully." })
        // Refresh live AI status after saving AI_PROVIDER
        if (type === "AI_PROVIDER") {
          fetch("/api/ai-providers").then((r) => r.json()).then(setLiveAi).catch(() => {})
        }
      } else {
        alert(data.error || "Failed to save")
      }
    } finally {
      setSaving(null)
    }
  }

  const toggleIntegration = async (type: Integration["type"], enabled: boolean) => {    const res  = await fetch("/api/integrations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, enabled }),
    })
    const data = await res.json()
    if (res.ok) setIntegrations((prev) => prev.map((i) => i.type === type ? data.integration : i))
  }

  const disconnectAI = async () => {
    setDisconnecting(true)
    setTestResult(null)
    try {
      const res = await fetch("/api/ai-providers", { method: "DELETE" })
      if (res.ok) {
        setIntegrations((prev) => prev.filter((i) => i.type !== "AI_PROVIDER"))
        setAiForm({ provider: "openai", apiKey: "", model: "", baseURL: "", region: "" })
        const fresh = await fetch("/api/ai-providers").then((r) => r.json())
        setLiveAi(fresh)
      }
    } finally {
      setDisconnecting(false)
    }
  }

  const testBitbucket = async () => {
    if (!bbForm.workspace || !bbForm.username || !bbForm.appPassword) return
    // Save first, then test
    setTestingBb(true)
    setTestResult(null)
    try {
      // Save credentials first
      const saveRes = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "BITBUCKET", enabled: true, settings: bbForm }),
      })
      if (!saveRes.ok) {
        const d = await saveRes.json()
        setTestResult({ type: "BITBUCKET", ok: false, msg: d.error || "Save failed" })
        return
      }
      const saveData = await saveRes.json()
      setIntegrations((prev) => {
        const exists = prev.find((i) => i.type === "BITBUCKET")
        if (exists) return prev.map((i) => i.type === "BITBUCKET" ? saveData.integration : i)
        return [...prev, saveData.integration]
      })
      // Now test by listing repos
      const testRes = await fetch("/api/integrations/bitbucket/repos")
      const testData = await testRes.json()
      if (testRes.ok) {
        setTestResult({ type: "BITBUCKET", ok: true, msg: `Connected — found ${testData.repos?.length ?? 0} repositories in workspace "${testData.workspace}".` })
      } else {
        setTestResult({ type: "BITBUCKET", ok: false, msg: testData.error || "Connection test failed" })
      }
    } catch {
      setTestResult({ type: "BITBUCKET", ok: false, msg: "Request failed — check credentials and workspace slug." })
    } finally {
      setTestingBb(false)
    }
  }

  const testSlack = async () => {
    if (!slackForm.webhookUrl) return
    setTestingSlack(true)
    setTestResult(null)
    try {
      const res = await fetch(slackForm.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: ":white_check_mark: *ThreatScan* — Slack integration test successful!" }),
      })
      if (res.ok) {
        setTestResult({ type: "SLACK", ok: true, msg: "Test message sent to Slack." })
      } else {
        setTestResult({ type: "SLACK", ok: false, msg: `Slack returned ${res.status}. Check webhook URL.` })
      }
    } catch {
      setTestResult({ type: "SLACK", ok: false, msg: "Request failed. Check webhook URL and network." })
    } finally {
      setTestingSlack(false)
    }
  }

  const jiraInt   = integrations.find((i) => i.type === "JIRA")
  const slackInt  = integrations.find((i) => i.type === "SLACK")
  const aiInt     = integrations.find((i) => i.type === "AI_PROVIDER")
  const ssoInt    = integrations.find((i) => i.type === "SSO")
  const bbInt     = integrations.find((i) => i.type === "BITBUCKET")

  const selectedSsoProvider = SSO_PROVIDERS.find((p) => p.value === ssoForm.provider)

  // --- loading state ---
  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      </div>
    )
  }

  // --- admin gate ---
  if (userRole !== "ADMIN") {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
        <Lock className="h-12 w-12 text-slate-300" />
        <h2 className="text-xl font-semibold text-slate-700">Admin access required</h2>
        <p className="text-sm text-slate-500 max-w-sm">
          Integration configuration is restricted to administrators. Contact your admin to update these settings.
        </p>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold">Integrations</h2>
        <p className="text-slate-500 mt-1 text-sm">
          Configure global connectors. These settings apply to all projects unless overridden per-project.
          Only administrators can modify these settings.
        </p>
      </div>

      {/* Status summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Jira",       icon: <Plug className="h-6 w-6" />,        color: "blue",  int: jiraInt  },
          { label: "Slack",      icon: <MessageSquare className="h-6 w-6"/>, color: "green", int: slackInt },
          { label: "Bitbucket",  icon: <GitBranch className="h-6 w-6" />,   color: "teal",  int: bbInt    },
          { label: "SSO",        icon: <KeyRound className="h-6 w-6" />,     color: "amber", int: ssoInt   },
        ].map(({ label, icon, color, int }) => (
          <Card key={label} className={`border-2 ${int?.enabled ? `border-${color}-200 bg-${color}-50/30` : "border-transparent"}`}>
            <CardContent className="pt-4 pb-3 flex items-center gap-3">
              <span className={`${int?.enabled ? `text-${color}-600` : "text-slate-300"}`}>{icon}</span>
              <div>
                <p className="font-semibold text-sm">{label}</p>
                <StatusBadge integration={int} />
              </div>
            </CardContent>
          </Card>
        ))}
        {/* AI Provider — special card reflecting live status from env or DB */}
        <Card className={`border-2 ${liveAi?.active ? "border-violet-200 bg-violet-50/30" : "border-transparent"}`}>
          <CardContent className="pt-4 pb-3 flex items-center gap-3">
            <Brain className={`h-6 w-6 ${liveAi?.active ? "text-violet-600" : "text-slate-300"}`} />
            <div>
              <p className="font-semibold text-sm">AI Provider</p>
              {liveAi?.active ? (
                <span className="text-xs text-green-600 font-medium flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  {AI_PROVIDERS.find((p) => p.value === liveAi.active)?.label ?? liveAi.active}
                </span>
              ) : (
                <Badge variant="secondary">Not configured</Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Jira ────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Plug className="h-4 w-4 text-blue-600" /> Jira
            </CardTitle>
            {jiraInt && (
              <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input type="checkbox" checked={jiraInt.enabled}
                  onChange={(e) => toggleIntegration("JIRA", e.target.checked)} className="rounded" />
                {jiraInt.enabled ? "Enabled" : "Disabled"}
              </label>
            )}
          </div>
          <CardDescription>
            Push threats as Jira Bug issues using the Jira REST API v3 (email + API token).{" "}
            <a href="https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline">
              How to get an API token <ExternalLink className="h-3 w-3" />
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Jira Base URL</Label>
              <Input value={jiraForm.jiraUrl} onChange={(e) => setJiraForm({ ...jiraForm, jiraUrl: e.target.value })}
                placeholder="https://yourorg.atlassian.net" className="text-sm h-8" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Project Key</Label>
              <Input value={jiraForm.projectKey} onChange={(e) => setJiraForm({ ...jiraForm, projectKey: e.target.value })}
                placeholder="e.g. SEC" className="text-sm h-8" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email</Label>
              <Input value={jiraForm.email} onChange={(e) => setJiraForm({ ...jiraForm, email: e.target.value })}
                placeholder="you@company.com" className="text-sm h-8" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">API Token</Label>
              <Input type="password" value={jiraForm.apiToken} onChange={(e) => setJiraForm({ ...jiraForm, apiToken: e.target.value })}
                placeholder="••••••••••••" className="text-sm h-8" />
            </div>
          </div>
          <SaveRow type="JIRA" saving={saving} saved={!!jiraInt} testResult={testResult} onSave={() => saveIntegration("JIRA")} />
          <InfoBox title="How it works">
            <p>• Each threat card gets a <strong>Jira</strong> button — click to push it as a Bug issue.</p>
            <p>• The issue key (e.g. SEC-42) is stored on the threat and shown as a link.</p>
            <p>• Pushing the same threat twice is prevented — the button becomes a link.</p>
          </InfoBox>
        </CardContent>
      </Card>

      {/* ── Slack ───────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-green-600" /> Slack
            </CardTitle>
            {slackInt && (
              <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input type="checkbox" checked={slackInt.enabled}
                  onChange={(e) => toggleIntegration("SLACK", e.target.checked)} className="rounded" />
                {slackInt.enabled ? "Enabled" : "Disabled"}
              </label>
            )}
          </div>
          <CardDescription>
            Send notifications to a Slack channel via an Incoming Webhook.{" "}
            <a href="https://api.slack.com/messaging/webhooks" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline">
              Create a webhook <ExternalLink className="h-3 w-3" />
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs">Incoming Webhook URL</Label>
            <Input value={slackForm.webhookUrl} onChange={(e) => setSlackForm({ webhookUrl: e.target.value })}
              placeholder="https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX"
              className="text-sm h-8" />
          </div>
          <InfoBox title="Events that trigger a notification">
            <p>• <strong>Analysis complete</strong> — threat count, critical / high summary</p>
            <p>• <strong>Critical threat detected</strong> — one alert per CRITICAL threat found</p>
            <p>• <strong>Mitigation status changed</strong> — when a threat is resolved or accepted</p>
          </InfoBox>
          {testResult?.type === "SLACK" && (
            <ResultBanner ok={testResult.ok} msg={testResult.msg} />
          )}
          <div className="flex items-center gap-3">
            <Button size="sm" onClick={() => saveIntegration("SLACK")} disabled={saving === "SLACK"}>
              {saving === "SLACK" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Slack Settings
            </Button>
            <Button size="sm" variant="outline" onClick={testSlack} disabled={testingSlack || !slackForm.webhookUrl}>
              {testingSlack ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Send Test Message
            </Button>
            {slackInt && <SavedBadge />}
          </div>
        </CardContent>
      </Card>

      {/* ── AI Provider ─────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Brain className="h-4 w-4 text-violet-600" /> AI Provider
            </CardTitle>
            {/* Connected badge */}
            {liveAi?.active && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 border border-green-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected
              </span>
            )}
          </div>
          <CardDescription>
            Connect an AI provider to power STRIDE threat analysis and TM Checker.
            Credentials saved here take priority over server environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">

          {/* ── CONNECTED STATE ── */}
          {liveAi?.active && aiInt ? (
            <div className="space-y-4">
              {/* Active provider display */}
              <div className="rounded-lg border border-green-200 bg-green-50 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center">
                    <Brain className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-green-800">
                      {AI_PROVIDERS.find((p) => p.value === liveAi.active)?.label ?? liveAi.active}
                    </p>
                    <p className="text-xs text-green-600">
                      {liveAi.model ? `Model: ${liveAi.model}` : "Using default model"}
                      {" · "}API key saved securely
                    </p>
                  </div>
                </div>
                <Button
                  size="sm" variant="outline"
                  className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 shrink-0"
                  onClick={disconnectAI}
                  disabled={disconnecting}
                >
                  {disconnecting
                    ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    : <X className="mr-1.5 h-3.5 w-3.5" />}
                  Disconnect
                </Button>
              </div>
              {/* Allow updating — show collapsed form */}
              <details className="group">
                <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-800 list-none flex items-center gap-1 select-none">
                  <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  Update credentials
                </summary>
                <div className="mt-3 space-y-3 pt-3 border-t border-slate-100">
                  {providerPicker(aiForm, (v) => setAiForm({ ...aiForm, provider: v }))}
                  {keyAndModelFields(aiForm, setAiForm)}
                  <SaveRow type="AI_PROVIDER" saving={saving} saved={false} testResult={testResult} onSave={() => saveIntegration("AI_PROVIDER")} />
                </div>
              </details>
            </div>

          ) : (
            /* ── NOT CONNECTED STATE ── */
            <div className="space-y-4">
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>No AI provider connected. Threat analysis and TM Checker will fail until you connect one below.</span>
              </div>

              {/* Provider selection */}
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Select provider</Label>
                <div className="grid grid-cols-3 gap-2">
                  {AI_PROVIDERS.map((p) => (
                    <button key={p.value}
                      onClick={() => setAiForm({ ...aiForm, provider: p.value })}
                      className={`flex flex-col items-center gap-1.5 px-3 py-3 rounded-lg border-2 text-xs font-medium transition-all ${
                        aiForm.provider === p.value
                          ? "border-violet-500 bg-violet-50 text-violet-700"
                          : "border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:bg-violet-50/40"
                      }`}>
                      <Brain className={`h-5 w-5 ${aiForm.provider === p.value ? "text-violet-600" : "text-slate-400"}`} />
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {keyAndModelFields(aiForm, setAiForm)}

              {testResult?.type === "AI_PROVIDER" && <ResultBanner ok={testResult.ok} msg={testResult.msg} />}

              <Button
                onClick={() => saveIntegration("AI_PROVIDER")}
                disabled={saving === "AI_PROVIDER" || (!aiForm.apiKey && !AI_PROVIDERS.find((p) => p.value === aiForm.provider)?.keyless)}
                className="bg-violet-600 hover:bg-violet-700 text-white w-full"
                size="sm"
              >
                {saving === "AI_PROVIDER"
                  ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Connecting…</>
                  : <><CheckCircle2 className="mr-2 h-4 w-4" /> Connect {AI_PROVIDERS.find((p) => p.value === aiForm.provider)?.label}</>}
              </Button>
            </div>
          )}

          <InfoBox title="How it works">
            <p>• API keys are stored encrypted in the database — never in source code.</p>
            <p>• A provider connected here <strong>always takes priority</strong> over server environment variables.</p>
            <p>• If no provider is connected, ThreatScan falls back to <code className="bg-slate-100 px-0.5 rounded">OPENAI_API_KEY</code>, <code className="bg-slate-100 px-0.5 rounded">ANTHROPIC_API_KEY</code>, or <code className="bg-slate-100 px-0.5 rounded">GITHUB_COPILOT_TOKEN</code> env vars.</p>
          </InfoBox>
        </CardContent>
      </Card>

      {/* ── Bitbucket ────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-teal-600" /> Bitbucket
            </CardTitle>
            {bbInt && (
              <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input type="checkbox" checked={bbInt.enabled}
                  onChange={(e) => toggleIntegration("BITBUCKET", e.target.checked)} className="rounded" />
                {bbInt.enabled ? "Enabled" : "Disabled"}
              </label>
            )}
          </div>
          <CardDescription>
            Scan a Bitbucket repository to auto-detect tech stack, services, auth mechanisms, and external
            dependencies from <code className="bg-slate-100 px-0.5 rounded text-xs">package.json</code>,{" "}
            <code className="bg-slate-100 px-0.5 rounded text-xs">docker-compose.yml</code>,{" "}
            <code className="bg-slate-100 px-0.5 rounded text-xs">*.tf</code>,{" "}
            <code className="bg-slate-100 px-0.5 rounded text-xs">.env.example</code>, and more.{" "}
            <a href="https://support.atlassian.com/bitbucket-cloud/docs/create-an-app-password/"
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline">
              How to create an App Password <ExternalLink className="h-3 w-3" />
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Workspace Slug</Label>
              <Input value={bbForm.workspace} onChange={(e) => setBbForm({ ...bbForm, workspace: e.target.value })}
                placeholder="e.g. my-org" className="text-sm h-8" />
              <p className="text-xs text-slate-400">The workspace identifier in your Bitbucket URL</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Username</Label>
              <Input value={bbForm.username} onChange={(e) => setBbForm({ ...bbForm, username: e.target.value })}
                placeholder="your-bitbucket-username" className="text-sm h-8" />
            </div>
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">App Password</Label>
              <Input type="password" value={bbForm.appPassword} onChange={(e) => setBbForm({ ...bbForm, appPassword: e.target.value })}
                placeholder="••••••••••••" className="text-sm h-8 font-mono" />
            </div>
          </div>

          <InfoBox title="Required App Password permissions">
            <p>• <strong>Repositories: Read</strong> — to list repos and read file contents</p>
            <p>Create at: <a href="https://bitbucket.org/account/settings/app-passwords/new" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">bitbucket.org/account/settings/app-passwords/new</a></p>
          </InfoBox>

          {testResult?.type === "BITBUCKET" && <ResultBanner ok={testResult.ok} msg={testResult.msg} />}

          <div className="flex items-center gap-3">
            <Button size="sm" onClick={testBitbucket}
              disabled={testingBb || !bbForm.workspace || !bbForm.username || !bbForm.appPassword}>
              {testingBb
                ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Testing…</>
                : <><RefreshCw className="mr-2 h-4 w-4" />Save &amp; Test Connection</>}
            </Button>
            {bbInt && !testingBb && testResult?.type !== "BITBUCKET" && <SavedBadge />}
          </div>
        </CardContent>
      </Card>

      {/* ── GitHub / GitLab ─────────────────────────────── */}
      {(["GITHUB", "GITLAB"] as const).map((kind) => (
        <GitHostCard
          key={kind}
          kind={kind}
          integration={integrations.find((i) => i.type === kind)}
          onSaved={(saved) =>
            setIntegrations((prev) => {
              const next = saved as Integration
              return prev.some((i) => i.type === kind) ? prev.map((i) => (i.type === kind ? next : i)) : [...prev, next]
            })
          }
        />
      ))}

      {/* ── SSO ─────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-600" /> Single Sign-On (SSO)
            </CardTitle>
            {ssoInt && (
              <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input type="checkbox" checked={ssoInt.enabled}
                  onChange={(e) => toggleIntegration("SSO", e.target.checked)} className="rounded" />
                {ssoInt.enabled ? "Enabled" : "Disabled"}
              </label>
            )}
          </div>
          <CardDescription>
            Allow users to sign in with your identity provider via OAuth 2.0 / OIDC.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Provider picker */}
          <div className="space-y-1">
            <Label className="text-xs">Identity Provider</Label>
            <div className="flex gap-2 flex-wrap">
              {SSO_PROVIDERS.map((p) => (
                <button key={p.value}
                  onClick={() => setSsoForm({ ...ssoForm, provider: p.value })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    ssoForm.provider === p.value
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-white text-slate-700 border-slate-200 hover:border-amber-400"
                  }`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Client ID</Label>
              <Input value={ssoForm.clientId}
                onChange={(e) => setSsoForm({ ...ssoForm, clientId: e.target.value })}
                placeholder="your-client-id" className="text-sm h-8" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Client Secret</Label>
              <Input type="password" value={ssoForm.clientSecret}
                onChange={(e) => setSsoForm({ ...ssoForm, clientSecret: e.target.value })}
                placeholder="••••••••••••" className="text-sm h-8" />
            </div>
            {selectedSsoProvider?.needsIssuer && (
              <div className="col-span-2 space-y-1">
                <Label className="text-xs">Issuer URL</Label>
                <Input value={ssoForm.issuerUrl}
                  onChange={(e) => setSsoForm({ ...ssoForm, issuerUrl: e.target.value })}
                  placeholder="https://your-domain.okta.com" className="text-sm h-8" />
              </div>
            )}
            {selectedSsoProvider?.needsTenant && (
              <div className="col-span-2 space-y-1">
                <Label className="text-xs">Tenant ID</Label>
                <Input value={ssoForm.tenantId}
                  onChange={(e) => setSsoForm({ ...ssoForm, tenantId: e.target.value })}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" className="text-sm h-8" />
              </div>
            )}
          </div>

          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              After saving, the server must be restarted for SSO to become active on the login page.
              The <strong>Callback URL</strong> to register with your IdP is:{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">
                {typeof window !== "undefined" ? window.location.origin : "https://your-domain"}/api/auth/callback/{ssoForm.provider}
              </code>
            </span>
          </div>

          {testResult?.type === "SSO" && <ResultBanner ok={testResult.ok} msg={testResult.msg} />}
          <SaveRow type="SSO" saving={saving} saved={!!ssoInt} testResult={testResult} onSave={() => saveIntegration("SSO")} />
        </CardContent>
      </Card>
    </div>
  )
}

// ── AI Provider helper renderers ─────────────────────────

function providerPicker(
  form: AiForm,
  onChange: (v: AiProvider) => void
): React.ReactNode {
  return (
    <div className="space-y-1">
      <Label className="text-xs font-medium text-slate-600">Select provider</Label>
      <div className="grid grid-cols-3 gap-2">
        {AI_PROVIDERS.map((p) => (
          <button key={p.value}
            onClick={() => onChange(p.value)}
            className={`flex flex-col items-center gap-1.5 px-3 py-3 rounded-lg border-2 text-xs font-medium transition-all ${
              form.provider === p.value
                ? "border-violet-500 bg-violet-50 text-violet-700"
                : "border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:bg-violet-50/40"
            }`}>
            <Brain className={`h-5 w-5 ${form.provider === p.value ? "text-violet-600" : "text-slate-400"}`} />
            {p.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function keyAndModelFields(
  form: AiForm,
  setForm: React.Dispatch<React.SetStateAction<AiForm>>
): React.ReactNode {
  const meta = AI_PROVIDERS.find((p) => p.value === form.provider)
  const hint = meta?.hint ?? "API key"
  return (
    <div className="space-y-3">
      {meta?.needsBase && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">Endpoint URL</Label>
          <Input
            value={form.baseURL}
            onChange={(e) => setForm((f) => ({ ...f, baseURL: e.target.value }))}
            placeholder={meta.basePlaceholder}
            className="text-sm h-8 font-mono"
          />
        </div>
      )}
      {meta?.needsRegion && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">AWS region</Label>
          <Input
            value={form.region}
            onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
            placeholder="us-east-1"
            className="text-sm h-8 font-mono"
          />
          <p className="text-xs text-slate-400">Uses the server&apos;s AWS credentials (environment, profile or IAM role) with bedrock:InvokeModel.</p>
        </div>
      )}
      {form.provider !== "bedrock" && (
      <div className="space-y-1">
        <Label className="text-xs font-medium text-slate-600">API Key{meta?.keyless ? <span className="text-slate-400 font-normal"> (optional)</span> : null}</Label>
        <Input
          type="password"
          value={form.apiKey}
          onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
          placeholder={hint}
          className="text-sm h-8 font-mono"
        />
      </div>
      )}
      <div className="space-y-1">
        <Label className="text-xs font-medium text-slate-600">
          Model{" "}
          <span className="text-slate-400 font-normal">
            {form.provider === "bedrock" || form.provider === "openai-compatible" ? "(required)" : "(optional)"}
          </span>
        </Label>
        <Input
          value={form.model}
          onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
          placeholder={form.provider === "bedrock" ? "e.g. a Claude model ID from the Bedrock console" : "Leave blank to use default model"}
          className="text-sm h-8"
        />
      </div>
    </div>
  )
}

// ── Shared sub-components ────────────────────────────────

function SaveRow({
  type, saving, saved, testResult, onSave,
}: {
  type: string
  saving: string | null
  saved: boolean
  testResult: { type: string; ok: boolean; msg: string } | null
  onSave: () => void
}) {
  return (
    <div className="flex items-center gap-3">
      <Button size="sm" onClick={onSave} disabled={saving === type}>
        {saving === type && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save Settings
      </Button>
      {saved && testResult?.type !== type && <SavedBadge />}
      {testResult?.type === type && testResult.ok && (
        <ResultBanner ok={testResult.ok} msg={testResult.msg} inline />
      )}
    </div>
  )
}

function SavedBadge() {
  return (
    <span className="text-xs text-green-600 flex items-center gap-1">
      <CheckCircle2 className="h-3.5 w-3.5" /> Saved
    </span>
  )
}

function ResultBanner({ ok, msg, inline }: { ok: boolean; msg: string; inline?: boolean }) {
  if (inline) {
    return (
      <span className={`text-xs flex items-center gap-1 ${ok ? "text-green-600" : "text-red-600"}`}>
        {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
        {msg}
      </span>
    )
  }
  return (
    <div className={`rounded-md p-2 text-xs flex items-center gap-2 ${ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
      {ok ? <CheckCircle2 className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
      {msg}
    </div>
  )
}

function InfoBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md bg-slate-50 border p-3 text-xs text-slate-600 space-y-1">
      <p className="font-medium text-slate-700">{title}</p>
      {children}
    </div>
  )
}
