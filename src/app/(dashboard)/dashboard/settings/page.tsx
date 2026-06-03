"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Key, User, Bell, Save, CheckCircle2, ShieldCheck, Brain, ArrowRight, AlertTriangle } from "lucide-react"

export default function SettingsPage() {
  const { data: session } = useSession()
  const [saved, setSaved] = useState(false)
  const [activeProvider, setActiveProvider] = useState<string | null | undefined>(undefined)
  const [globalRole, setGlobalRole] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/ai-providers")
      .then((r) => r.json())
      .then((data) => setActiveProvider(data.active ?? null))
      .catch(() => setActiveProvider(null))
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setGlobalRole(d.globalRole ?? null))
      .catch(() => {})
  }, [])

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const PROVIDER_LABELS: Record<string, string> = {
    "openai":         "OpenAI",
    "anthropic":      "Anthropic",
    "github-copilot": "GitHub Copilot",
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-3xl font-bold">Settings</h2>
        <p className="text-slate-500">Manage your account and application preferences</p>
      </div>

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="h-4 w-4" />
            Profile
          </CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input defaultValue={session?.user?.name || ""} placeholder="Your name" />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={session?.user?.email || ""} disabled className="bg-slate-50" />
              <p className="text-xs text-slate-500">Email cannot be changed</p>
            </div>
            <Button type="submit" size="sm">
              {saved ? (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" />
                  Saved
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Save Changes
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* AI Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Key className="h-4 w-4" />
            AI Configuration
          </CardTitle>
          <CardDescription>AI provider powering STRIDE analysis and TM Checker</CardDescription>
        </CardHeader>
        <CardContent>
          {/* Loading */}
          {activeProvider === undefined && (
            <div className="h-10 flex items-center">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
            </div>
          )}

          {/* Connected */}
          {activeProvider && (
            <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 flex items-start gap-3">
              <Brain className="h-5 w-5 text-violet-600 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-violet-800">
                  {PROVIDER_LABELS[activeProvider] ?? activeProvider} — Connected
                </p>
                <p className="text-xs text-violet-700 mt-0.5">
                  Managed via <strong>Dashboard → Integrations</strong>. Credentials are stored
                  securely in the database.
                </p>
                {globalRole === "ADMIN" && (
                  <a
                    href="/dashboard/integrations"
                    className="inline-flex items-center gap-1 text-xs text-violet-700 font-medium underline underline-offset-2 hover:text-violet-900 mt-2"
                  >
                    Manage in Integrations <ArrowRight className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Not connected */}
          {activeProvider === null && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-amber-800">No AI provider connected</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Threat analysis and TM Checker will fail until an admin connects a provider.
                </p>
                {globalRole === "ADMIN" && (
                  <a
                    href="/dashboard/integrations"
                    className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium underline underline-offset-2 hover:text-amber-900 mt-2"
                  >
                    Connect a provider <ArrowRight className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notifications placeholder */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4" />
            Notifications
          </CardTitle>
          <CardDescription>Notification preferences — coming soon</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-500">Email and in-app notifications will be configurable here in a future update.</p>
        </CardContent>
      </Card>

      {/* Role & Access */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4" />
            Role &amp; Access
          </CardTitle>
          <CardDescription>Your current permission level</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
              globalRole === "ADMIN" ? "bg-blue-100 text-blue-700" :
              globalRole === "READONLY" ? "bg-slate-100 text-slate-500" :
              "bg-green-100 text-green-700"
            }`}>
              {globalRole ?? "MEMBER"}
            </span>
            <p className="text-sm text-slate-500">
              {globalRole === "ADMIN" ? "You have full administrative access." :
               globalRole === "READONLY" ? "You have read-only access. Contact an admin to change this." :
               "You can create and manage your projects."}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
