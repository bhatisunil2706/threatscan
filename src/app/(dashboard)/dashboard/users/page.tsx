"use client"

import { useEffect, useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  UserPlus,
  Loader2,
  X,
  ChevronDown,
  Trash2,
  Shield,
  Copy,
  Check,
  Search,
  AlertTriangle,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type GlobalRole = "ADMIN" | "DEVELOPER" | "SECURITY_CHAMPION" | "POLICY_MANAGER" | "READONLY"
type UserScope = "ENTIRE_ORG" | "USERS_PROJECTS" | "CUSTOM"

type UserRow = {
  id: string
  name: string | null
  email: string
  globalRole: GlobalRole
  scope: UserScope
  mustChangePassword: boolean
  createdAt: string
  _count: { projects: number }
}

type ProjectOption = {
  id: string
  name: string
  team: { name: string } | null
}

// ─── Role config ──────────────────────────────────────────────────────────────

const ROLES: { value: GlobalRole; label: string; description: string }[] = [
  {
    value: "ADMIN",
    label: "Admin",
    description: "Has full visibility and management capabilities",
  },
  {
    value: "DEVELOPER",
    label: "Developer",
    description:
      "Can view issues and perform remediation/collaboration actions (such as updating mitigation status, adding comments and manual threats)",
  },
  {
    value: "SECURITY_CHAMPION",
    label: "Security Champion",
    description:
      "Can view applications and perform certain application-related actions; can view issues and perform all issue-related actions (including the ability to re-run analysis and change severity)",
  },
  {
    value: "POLICY_MANAGER",
    label: "Policy Manager",
    description:
      "Has full visibility and management capabilities for applications, issues, policies, workflows, and exports",
  },
  {
    value: "READONLY",
    label: "Read Only",
    description: "Has read-only access to all pages; cannot perform actions",
  },
]

const SCOPES: { value: UserScope; label: string; description: string }[] = [
  {
    value: "ENTIRE_ORG",
    label: "Entire organization",
    description: "All applications and issues in the organization",
  },
  {
    value: "USERS_PROJECTS",
    label: "User's applications only",
    description: "Applications and issues for which the user is the App owner or team member",
  },
  {
    value: "CUSTOM",
    label: "Custom",
    description: "Applications and issues with the specific projects selected below",
  },
]

const ROLE_COLORS: Record<GlobalRole, string> = {
  ADMIN: "bg-purple-100 text-purple-700 border-purple-200",
  DEVELOPER: "bg-blue-100 text-blue-700 border-blue-200",
  SECURITY_CHAMPION: "bg-indigo-100 text-indigo-700 border-indigo-200",
  POLICY_MANAGER: "bg-green-100 text-green-700 border-green-200",
  READONLY: "bg-slate-100 text-slate-600 border-slate-200",
}

// ─── Invite Result type ───────────────────────────────────────────────────────

type InviteResult = { email: string; status: "created" | "exists"; tempPassword?: string }

// ─── Invite Modal ─────────────────────────────────────────────────────────────

function InviteModal({
  projects,
  onClose,
  onInvited,
}: {
  projects: ProjectOption[]
  onClose: () => void
  onInvited: (results: InviteResult[]) => void
}) {
  const [emailInput, setEmailInput] = useState("")
  const [emails, setEmails] = useState<string[]>([])
  const [emailError, setEmailError] = useState("")
  const [selectedRole, setSelectedRole] = useState<GlobalRole | "">("")
  const [roleOpen, setRoleOpen] = useState(false)
  const [scope, setScope] = useState<UserScope>("ENTIRE_ORG")
  const [selectedProjects, setSelectedProjects] = useState<string[]>([])
  const [projectSearch, setProjectSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [results, setResults] = useState<InviteResult[] | null>(null)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const emailInputRef = useRef<HTMLInputElement>(null)

  function parseEmailInput(raw: string): string[] {
    return raw
      .split(/[,;\n]+/)
      .map((e) => e.trim())
      .filter((e) => e.length > 0)
  }

  function isValidEmail(e: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
  }

  function addEmails(raw: string) {
    const parsed = parseEmailInput(raw)
    const valid = parsed.filter(isValidEmail)
    const invalid = parsed.filter((e) => !isValidEmail(e))
    if (invalid.length > 0) {
      setEmailError(`Invalid email(s): ${invalid.join(", ")}`)
      return
    }
    setEmailError("")
    const newEmails = [...new Set([...emails, ...valid])]
    setEmails(newEmails)
    setEmailInput("")
  }

  function handleEmailKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      if (emailInput.trim()) addEmails(emailInput)
    }
  }

  function handleEmailBlur() {
    if (emailInput.trim()) addEmails(emailInput)
  }

  function removeEmail(email: string) {
    setEmails(emails.filter((e) => e !== email))
  }

  function toggleProject(id: string) {
    setSelectedProjects((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    )
  }

  async function handleInvite() {
    if (emails.length === 0) {
      setError("Add at least one email address.")
      return
    }
    if (!selectedRole) {
      setError("Please assign a role.")
      return
    }
    if (scope === "CUSTOM" && selectedProjects.length === 0) {
      setError("Select at least one project for custom scope.")
      return
    }

    setLoading(true)
    setError("")
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emails,
          globalRole: selectedRole,
          scope,
          projectIds: scope === "CUSTOM" ? selectedProjects : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to invite users")
      setResults(data.results)
      onInvited(data.results)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed")
    } finally {
      setLoading(false)
    }
  }

  function copyCredentials(email: string, tempPassword: string, idx: number) {
    navigator.clipboard.writeText(`Email: ${email}\nTemporary Password: ${tempPassword}`)
    setCopiedIndex(idx)
    setTimeout(() => setCopiedIndex(null), 2000)
  }

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectSearch.toLowerCase())
  )

  // ── Results view ─────────────────────────────────────────────────────────────
  if (results) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-lg">
          <div className="flex items-center justify-between p-5 border-b">
            <h3 className="text-lg font-semibold">Invitation Results</h3>
            <button onClick={onClose}><X className="h-5 w-5 text-slate-400" /></button>
          </div>
          <div className="p-5 space-y-3">
            {results.map((r, i) => (
              <div
                key={r.email}
                className={`rounded-lg border p-3 flex items-start justify-between gap-3 ${r.status === "exists" ? "bg-yellow-50 border-yellow-200" : "bg-green-50 border-green-200"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-800">{r.email}</p>
                  {r.status === "exists" ? (
                    <p className="text-xs text-yellow-700 mt-0.5">Already exists — no changes made</p>
                  ) : (
                    <>
                      <p className="text-xs text-green-700 mt-0.5">Account created successfully</p>
                      {r.tempPassword && (
                        <p className="text-xs font-mono mt-1 bg-white/80 rounded px-2 py-1 border border-green-200 inline-block">
                          Temp password: <strong>{r.tempPassword}</strong>
                        </p>
                      )}
                    </>
                  )}
                </div>
                {r.status === "created" && r.tempPassword && (
                  <button
                    onClick={() => copyCredentials(r.email, r.tempPassword!, i)}
                    className="shrink-0 text-green-600 hover:text-green-800"
                    title="Copy credentials"
                  >
                    {copiedIndex === i ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>
            ))}
            <p className="text-xs text-slate-500 pt-1">
              Share the temporary password with the user. They will be prompted to change it on next login.
            </p>
          </div>
          <div className="flex justify-end p-5 border-t">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </div>
    )
  }

  // ── Invite form ───────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <h3 className="text-lg font-semibold">Invite users</h3>
          <button onClick={onClose}><X className="h-5 w-5 text-slate-400" /></button>
        </div>

        <div className="p-5 space-y-5">
          {error && (
            <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-600 flex gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {/* Email input */}
          <div className="space-y-2">
            <div
              className="min-h-[48px] rounded-lg border border-slate-300 px-3 py-2 flex flex-wrap gap-1.5 cursor-text focus-within:ring-2 focus-within:ring-violet-500 focus-within:border-violet-500"
              onClick={() => emailInputRef.current?.focus()}
            >
              {emails.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 text-xs px-2.5 py-1"
                >
                  {email}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeEmail(email) }}
                    className="hover:text-violet-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                ref={emailInputRef}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={handleEmailKeyDown}
                onBlur={handleEmailBlur}
                placeholder={emails.length === 0 ? "Emails" : ""}
                className="flex-1 min-w-32 outline-none text-sm bg-transparent placeholder:text-slate-400"
              />
            </div>
            {emailError && <p className="text-xs text-red-500">{emailError}</p>}
            <p className="text-xs text-slate-500">
              To add more than one email, press Enter between them. Or paste a list of emails
              separated by commas (,) or semi-colons (;). Note that the role and scope you assign
              will apply to all of these users.
            </p>
          </div>

          {/* Role picker */}
          <div className="space-y-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setRoleOpen(!roleOpen)}
                className={`w-full rounded-lg border px-4 py-3 text-left flex items-center justify-between transition-colors ${roleOpen ? "border-violet-500 ring-2 ring-violet-500" : "border-slate-300 hover:border-slate-400"}`}
              >
                <span className={selectedRole ? "text-slate-800 font-medium" : "text-slate-400"}>
                  {selectedRole ? ROLES.find((r) => r.value === selectedRole)?.label : "Assign role"}
                </span>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${roleOpen ? "rotate-180" : ""}`} />
              </button>

              {roleOpen && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 rounded-lg border border-violet-500 bg-white shadow-lg ring-2 ring-violet-500">
                  {ROLES.map((role) => (
                    <button
                      key={role.value}
                      type="button"
                      onClick={() => { setSelectedRole(role.value); setRoleOpen(false) }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-0"
                    >
                      <p className="text-sm font-semibold text-slate-800">{role.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{role.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500">
              For a detailed comparison of roles and their capabilities, ask your administrator.
            </p>
          </div>

          {/* Scope picker */}
          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                Assign scope
                <span className="h-4 w-4 rounded-full bg-slate-300 text-slate-600 text-xs flex items-center justify-center font-bold cursor-help" title="Controls which projects this user can access">i</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">The user can access these applications (and their related issues):</p>
            </div>
            <div className="space-y-2">
              {SCOPES.map((s) => (
                <label
                  key={s.value}
                  className="flex items-start gap-3 cursor-pointer group"
                >
                  <div className="mt-0.5 h-4 w-4 shrink-0">
                    <input
                      type="radio"
                      name="scope"
                      value={s.value}
                      checked={scope === s.value}
                      onChange={() => setScope(s.value)}
                      className="h-4 w-4 accent-violet-600"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800 group-hover:text-violet-700">{s.label}</p>
                    <p className="text-xs text-slate-500">{s.description}</p>
                  </div>
                </label>
              ))}
            </div>

            {/* Custom scope project picker */}
            {scope === "CUSTOM" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <p className="text-xs font-medium text-slate-700">Select projects:</p>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Search projects..."
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    className="pl-7 h-7 text-xs"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {filteredProjects.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-2">No projects found</p>
                  ) : (
                    filteredProjects.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={selectedProjects.includes(p.id)}
                          onChange={() => toggleProject(p.id)}
                          className="h-3.5 w-3.5 accent-violet-600"
                        />
                        <span className="text-xs text-slate-700 flex-1">{p.name}</span>
                        {p.team && <span className="text-xs text-slate-400">{p.team.name}</span>}
                      </label>
                    ))
                  )}
                </div>
                {selectedProjects.length > 0 && (
                  <p className="text-xs text-violet-600">{selectedProjects.length} project(s) selected</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-5 pb-5 pt-3 border-t sticky bottom-0 bg-white">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            CANCEL
          </Button>
          <Button
            onClick={handleInvite}
            disabled={loading || emails.length === 0 || !selectedRole}
            className="bg-violet-600 hover:bg-violet-700 text-white px-6"
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            INVITE
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Edit Role/Scope Modal ────────────────────────────────────────────────────

function EditUserModal({
  user,
  projects,
  onClose,
  onUpdated,
}: {
  user: UserRow
  projects: ProjectOption[]
  onClose: () => void
  onUpdated: (updated: UserRow) => void
}) {
  const [selectedRole, setSelectedRole] = useState<GlobalRole>(user.globalRole)
  const [roleOpen, setRoleOpen] = useState(false)
  const [scope, setScope] = useState<UserScope>(user.scope)
  const [selectedProjects, setSelectedProjects] = useState<string[]>([])
  const [projectSearch, setProjectSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  function toggleProject(id: string) {
    setSelectedProjects((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    )
  }

  async function handleSave() {
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          globalRole: selectedRole,
          scope,
          projectIds: scope === "CUSTOM" ? selectedProjects : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update user")
      onUpdated({ ...user, globalRole: selectedRole, scope })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed")
    } finally {
      setLoading(false)
    }
  }

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectSearch.toLowerCase())
  )

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-lg font-semibold">Edit access</h3>
            <p className="text-sm text-slate-500">{user.email}</p>
          </div>
          <button onClick={onClose}><X className="h-5 w-5 text-slate-400" /></button>
        </div>

        <div className="p-5 space-y-5">
          {error && <p className="text-sm text-red-600 bg-red-50 rounded p-2">{error}</p>}

          {/* Role */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Role</Label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setRoleOpen(!roleOpen)}
                className={`w-full rounded-lg border px-4 py-3 text-left flex items-center justify-between ${roleOpen ? "border-violet-500 ring-2 ring-violet-500" : "border-slate-300"}`}
              >
                <span className="text-sm font-medium">{ROLES.find((r) => r.value === selectedRole)?.label}</span>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${roleOpen ? "rotate-180" : ""}`} />
              </button>
              {roleOpen && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 rounded-lg border border-violet-500 bg-white shadow-lg ring-2 ring-violet-500">
                  {ROLES.map((role) => (
                    <button
                      key={role.value}
                      type="button"
                      onClick={() => { setSelectedRole(role.value); setRoleOpen(false) }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0"
                    >
                      <p className="text-sm font-semibold">{role.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{role.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Scope */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Scope</Label>
            <div className="space-y-2">
              {SCOPES.map((s) => (
                <label key={s.value} className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="edit-scope"
                    value={s.value}
                    checked={scope === s.value}
                    onChange={() => setScope(s.value)}
                    className="mt-0.5 h-4 w-4 accent-violet-600"
                  />
                  <div>
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-xs text-slate-500">{s.description}</p>
                  </div>
                </label>
              ))}
            </div>

            {scope === "CUSTOM" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 mt-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Search projects..."
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    className="pl-7 h-7 text-xs"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {filteredProjects.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={selectedProjects.includes(p.id)}
                        onChange={() => toggleProject(p.id)}
                        className="h-3.5 w-3.5 accent-violet-600"
                      />
                      <span className="text-xs flex-1">{p.name}</span>
                      {p.team && <span className="text-xs text-slate-400">{p.team.name}</span>}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 p-5 border-t">
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button onClick={handleSave} disabled={loading} className="bg-violet-600 hover:bg-violet-700 text-white">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Users Page ──────────────────────────────────────────────────────────

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [projects, setProjects] = useState<ProjectOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [showInvite, setShowInvite] = useState(false)
  const [editUser, setEditUser] = useState<UserRow | null>(null)
  const [search, setSearch] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/projects").then((r) => r.json()),
    ])
      .then(([ud, pd]) => {
        if (ud.error) {
          setError(ud.error)
        } else {
          setUsers(ud.users || [])
          setProjects(pd.projects || [])
        }
      })
      .catch(() => setError("Failed to load users"))
      .finally(() => setLoading(false))
  }, [])

  const handleDelete = async (userId: string, email: string) => {
    if (!confirm(`Remove ${email} from the organization? This action cannot be undone.`)) return
    setDeletingId(userId)
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setUsers((prev) => prev.filter((u) => u.id !== userId))
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete user")
    } finally {
      setDeletingId(null)
    }
  }

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.name || "").toLowerCase().includes(search.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-24 flex-col gap-3">
        <AlertTriangle className="h-10 w-10 text-yellow-400" />
        <p className="text-slate-600">{error}</p>
        <p className="text-sm text-slate-400">You may not have admin access to this page.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Users & Access</h2>
          <p className="text-slate-500 mt-1">Manage team members and their permissions</p>
        </div>
        <Button
          onClick={() => setShowInvite(true)}
          className="bg-violet-600 hover:bg-violet-700 text-white"
        >
          <UserPlus className="mr-2 h-4 w-4" />
          Invite users
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {(["ADMIN", "DEVELOPER", "SECURITY_CHAMPION", "POLICY_MANAGER", "READONLY"] as GlobalRole[]).map((role) => {
          const count = users.filter((u) => u.globalRole === role).length
          const roleLabel = ROLES.find((r) => r.value === role)?.label ?? role
          return (
            <Card key={role} className="text-center">
              <CardContent className="pt-4 pb-3">
                <div className="text-2xl font-bold">{count}</div>
                <p className="text-xs text-slate-500 mt-0.5">{roleLabel}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* User table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-violet-600" />
                Organization Members ({users.length})
              </CardTitle>
              <CardDescription>All users and their assigned roles and scopes</CardDescription>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 w-56"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-500 text-xs uppercase tracking-wide">
                  <th className="pb-3 font-medium">User</th>
                  <th className="pb-3 font-medium">Role</th>
                  <th className="pb-3 font-medium">Scope</th>
                  <th className="pb-3 font-medium">Projects</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Joined</th>
                  <th className="pb-3 font-medium w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center text-xs font-semibold shrink-0">
                          {(user.name || user.email)[0].toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-800">{user.name || "—"}</p>
                          <p className="text-xs text-slate-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_COLORS[user.globalRole]}`}>
                        {ROLES.find((r) => r.value === user.globalRole)?.label ?? user.globalRole}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="text-xs text-slate-600">
                        {SCOPES.find((s) => s.value === user.scope)?.label ?? user.scope}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-600 text-xs">{user._count.projects}</td>
                    <td className="py-3 pr-4">
                      {user.mustChangePassword ? (
                        <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-700 px-2 py-0.5 text-xs">
                          Pending setup
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-green-100 text-green-700 px-2 py-0.5 text-xs">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-500 text-xs">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setEditUser(user)}
                          className="rounded p-1 text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors"
                          title="Edit access"
                        >
                          <Shield className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(user.id, user.email)}
                          disabled={deletingId === user.id}
                          className="rounded p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Remove user"
                        >
                          {deletingId === user.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                      {search ? `No users matching "${search}"` : "No users found"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Role reference */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Role Capabilities</CardTitle>
          <CardDescription>What each role can do in ThreatScan</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ROLES.map((role) => (
              <div key={role.value} className={`rounded-lg border p-3 ${ROLE_COLORS[role.value]}`}>
                <p className="font-semibold text-sm">{role.label}</p>
                <p className="text-xs mt-1 opacity-80">{role.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Modals */}
      {showInvite && (
        <InviteModal
          projects={projects}
          onClose={() => setShowInvite(false)}
          onInvited={(results) => {
            // Reload users list after invite
            fetch("/api/admin/users")
              .then((r) => r.json())
              .then((d) => setUsers(d.users || []))
              .catch(() => {})
          }}
        />
      )}

      {editUser && (
        <EditUserModal
          user={editUser}
          projects={projects}
          onClose={() => setEditUser(null)}
          onUpdated={(updated) => {
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
          }}
        />
      )}
    </div>
  )
}
