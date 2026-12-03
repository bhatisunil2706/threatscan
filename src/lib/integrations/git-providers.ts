/**
 * Git hosts behind one interface: Bitbucket Cloud, GitHub (incl. Enterprise
 * Server) and GitLab (incl. self-managed).
 *
 * Each provider gives a RepoReader for the scanner, a repository list, and
 * (used by the pull-request check) a way to read a PR's changed files and to
 * post a comment.
 */

import { prisma } from "@/lib/prisma"
import { validateSafeUrl } from "@/lib/security/ssrf"
import {
  bitbucketReader,
  getBitbucketSettings,
  isValidRepoSlug,
  listRepositories as listBitbucketRepos,
  type RepoEntry,
  type RepoReader,
} from "@/lib/integrations/bitbucket"

export type GitProviderKind = "bitbucket" | "github" | "gitlab"
export const GIT_PROVIDERS: GitProviderKind[] = ["bitbucket", "github", "gitlab"]

export type GitRepo = {
  /** Identifier passed back to the API: Bitbucket slug, GitHub owner/repo, GitLab group/project. */
  id: string
  name: string
  defaultBranch: string
  isPrivate: boolean
  updatedAt: string | null
  url: string
}

export type ChangedFile = { path: string; status: "added" | "modified" | "removed" | "renamed"; patch: string }

export type GithubSettings = { token: string; apiBase?: string; org?: string; webhookSecret?: string }
export type GitlabSettings = { token: string; baseUrl?: string; group?: string; webhookSecret?: string }

const GH_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/
const GL_PATH = /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+){1,10}$/

export function isValidRepoId(kind: GitProviderKind, id: string): boolean {
  if (id.includes("..")) return false
  if (kind === "github") return GH_REPO.test(id)
  if (kind === "gitlab") return GL_PATH.test(id)
  return isValidRepoSlug(id)
}

function encodePath(path: string): string {
  const parts = path.split("/").filter(Boolean)
  if (parts.some((p) => p === "." || p === "..")) throw new Error("Invalid repository path")
  return parts.map(encodeURIComponent).join("/")
}

function safeBase(url: string | undefined, fallback: string): string {
  const raw = (url || fallback).replace(/\/+$/, "")
  const check = validateSafeUrl(raw, { requireHttps: true })
  if (!check.ok) throw new Error(`Invalid API base URL: ${check.reason}`)
  return raw
}

async function settingsFor<T>(type: "GITHUB" | "GITLAB"): Promise<T | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = await prisma.integration.findFirst({ where: { projectId: null, type: type as any, enabled: true } })
  const s = row?.settings as Record<string, string> | undefined
  return s?.token ? (s as unknown as T) : null
}

export const getGithubSettings = () => settingsFor<GithubSettings>("GITHUB")
export const getGitlabSettings = () => settingsFor<GitlabSettings>("GITLAB")

// ─── GitHub ───────────────────────────────────────────────────────────────────

function ghHeaders(s: GithubSettings, accept = "application/vnd.github+json"): HeadersInit {
  return {
    Authorization: `Bearer ${s.token}`,
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ThreatScan",
  }
}

export function githubReader(s: GithubSettings, repo: string, branch: string): RepoReader {
  if (!GH_REPO.test(repo)) throw new Error("Invalid GitHub repository (expected owner/repo)")
  const api = safeBase(s.apiBase, "https://api.github.com")
  const base = `${api}/repos/${repo.split("/").map(encodeURIComponent).join("/")}/contents`
  const ref = `ref=${encodeURIComponent(branch)}`
  const web = api === "https://api.github.com" ? "https://github.com" : api.replace(/\/api\/v3$/, "")
  return {
    repoUrl: `${web}/${repo}`,
    async readFile(path) {
      const res = await fetch(`${base}/${encodePath(path)}?${ref}`, { headers: ghHeaders(s, "application/vnd.github.raw+json") })
      return res.ok ? res.text() : null
    },
    async listDir(path) {
      const p = encodePath(path)
      const res = await fetch(`${base}${p ? `/${p}` : ""}?${ref}`, { headers: ghHeaders(s) })
      if (!res.ok) return []
      const data = await res.json()
      if (!Array.isArray(data)) return []
      return data.map((e: { path: string; type: string }) => ({
        path: e.path,
        type: e.type === "dir" ? "commit_directory" : "commit_file",
      })) as RepoEntry[]
    },
  }
}

async function githubRepos(s: GithubSettings): Promise<GitRepo[]> {
  const api = safeBase(s.apiBase, "https://api.github.com")
  const first = s.org
    ? `${api}/orgs/${encodeURIComponent(s.org)}/repos?per_page=100&sort=updated`
    : `${api}/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member`
  const out: GitRepo[] = []
  let url: string | null = first
  for (let page = 0; url && page < 5; page++) {
    const res: Response = await fetch(url, { headers: ghHeaders(s) })
    if (!res.ok) throw new Error(`GitHub API error ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = (await res.json()) as Array<Record<string, unknown>>
    for (const r of data) {
      out.push({
        id: String(r.full_name),
        name: String(r.name),
        defaultBranch: String(r.default_branch ?? "main"),
        isPrivate: Boolean(r.private),
        updatedAt: (r.pushed_at as string) ?? null,
        url: String(r.html_url),
      })
    }
    const next: RegExpMatchArray | null = (res.headers.get("link") ?? "").match(/<([^>]+)>;\s*rel="next"/)
    url = next ? next[1] : null
  }
  return out
}

async function githubPrFiles(s: GithubSettings, repo: string, pr: number): Promise<ChangedFile[]> {
  if (!GH_REPO.test(repo)) throw new Error("Invalid GitHub repository")
  const api = safeBase(s.apiBase, "https://api.github.com")
  const files: ChangedFile[] = []
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(`${api}/repos/${repo}/pulls/${pr}/files?per_page=100&page=${page}`, { headers: ghHeaders(s) })
    if (!res.ok) throw new Error(`GitHub API error ${res.status}`)
    const data = (await res.json()) as Array<{ filename: string; status: string; patch?: string }>
    for (const f of data) {
      files.push({
        path: f.filename,
        status: f.status === "added" ? "added" : f.status === "removed" ? "removed" : f.status === "renamed" ? "renamed" : "modified",
        patch: f.patch ?? "",
      })
    }
    if (data.length < 100) break
  }
  return files
}

async function githubComment(s: GithubSettings, repo: string, pr: number, body: string): Promise<string | null> {
  const api = safeBase(s.apiBase, "https://api.github.com")
  const res = await fetch(`${api}/repos/${repo}/issues/${pr}/comments`, {
    method: "POST",
    headers: { ...ghHeaders(s), "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  })
  if (!res.ok) throw new Error(`GitHub comment failed: ${res.status}`)
  return ((await res.json()) as { html_url?: string }).html_url ?? null
}

// ─── GitLab ───────────────────────────────────────────────────────────────────

function glHeaders(s: GitlabSettings): HeadersInit {
  return { "PRIVATE-TOKEN": s.token, "User-Agent": "ThreatScan" }
}

function glProject(s: GitlabSettings, project: string): string {
  if (!GL_PATH.test(project) || project.includes("..")) throw new Error("Invalid GitLab project path (expected group/project)")
  return `${safeBase(s.baseUrl, "https://gitlab.com")}/api/v4/projects/${encodeURIComponent(project)}`
}

export function gitlabReader(s: GitlabSettings, project: string, branch: string): RepoReader {
  const base = glProject(s, project)
  const ref = `ref=${encodeURIComponent(branch)}`
  return {
    repoUrl: `${safeBase(s.baseUrl, "https://gitlab.com")}/${project}`,
    async readFile(path) {
      encodePath(path) // traversal check
      const res = await fetch(`${base}/repository/files/${encodeURIComponent(path.replace(/^\/+/, ""))}/raw?${ref}`, {
        headers: glHeaders(s),
      })
      return res.ok ? res.text() : null
    },
    async listDir(path) {
      const p = encodePath(path)
      const res = await fetch(
        `${base}/repository/tree?per_page=100&${ref}${p ? `&path=${encodeURIComponent(decodeURIComponent(p))}` : ""}`,
        { headers: glHeaders(s) }
      )
      if (!res.ok) return []
      const data = (await res.json()) as Array<{ path: string; type: string }>
      return data.map((e) => ({
        path: e.path,
        type: e.type === "tree" ? "commit_directory" : "commit_file",
      })) as RepoEntry[]
    },
  }
}

async function gitlabRepos(s: GitlabSettings): Promise<GitRepo[]> {
  const api = `${safeBase(s.baseUrl, "https://gitlab.com")}/api/v4`
  const out: GitRepo[] = []
  for (let page = 1; page <= 5; page++) {
    const url = s.group
      ? `${api}/groups/${encodeURIComponent(s.group)}/projects?include_subgroups=true&per_page=100&page=${page}&order_by=last_activity_at`
      : `${api}/projects?membership=true&simple=true&per_page=100&page=${page}&order_by=last_activity_at`
    const res = await fetch(url, { headers: glHeaders(s) })
    if (!res.ok) throw new Error(`GitLab API error ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = (await res.json()) as Array<Record<string, unknown>>
    for (const r of data) {
      out.push({
        id: String(r.path_with_namespace),
        name: String(r.name),
        defaultBranch: String(r.default_branch ?? "main"),
        isPrivate: r.visibility !== "public",
        updatedAt: (r.last_activity_at as string) ?? null,
        url: String(r.web_url),
      })
    }
    if (data.length < 100) break
  }
  return out
}

async function gitlabMrFiles(s: GitlabSettings, project: string, mr: number): Promise<ChangedFile[]> {
  const res = await fetch(`${glProject(s, project)}/merge_requests/${mr}/diffs?per_page=100`, { headers: glHeaders(s) })
  if (!res.ok) throw new Error(`GitLab API error ${res.status}`)
  const data = (await res.json()) as Array<{ new_path: string; diff: string; new_file: boolean; deleted_file: boolean; renamed_file: boolean }>
  return data.map((d) => ({
    path: d.new_path,
    status: d.new_file ? "added" : d.deleted_file ? "removed" : d.renamed_file ? "renamed" : "modified",
    patch: d.diff ?? "",
  }))
}

async function gitlabComment(s: GitlabSettings, project: string, mr: number, body: string): Promise<string | null> {
  const res = await fetch(`${glProject(s, project)}/merge_requests/${mr}/notes`, {
    method: "POST",
    headers: { ...glHeaders(s), "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  })
  if (!res.ok) throw new Error(`GitLab comment failed: ${res.status}`)
  return null
}

// ─── Bitbucket PR helpers ────────────────────────────────────────────────────

function bbAuth(s: { username: string; appPassword: string }): string {
  return "Basic " + Buffer.from(`${s.username}:${s.appPassword}`).toString("base64")
}

async function bitbucketPrFiles(repo: string, pr: number): Promise<ChangedFile[]> {
  const s = await getBitbucketSettings()
  if (!s) throw new Error("Bitbucket is not configured")
  if (!isValidRepoSlug(repo) || !isValidRepoSlug(s.workspace)) throw new Error("Invalid Bitbucket repository")
  const res = await fetch(`https://api.bitbucket.org/2.0/repositories/${s.workspace}/${repo}/pullrequests/${pr}/diff`, {
    headers: { Authorization: bbAuth(s) },
  })
  if (!res.ok) throw new Error(`Bitbucket API error ${res.status}`)
  return splitUnifiedDiff(await res.text())
}

async function bitbucketComment(repo: string, pr: number, body: string): Promise<string | null> {
  const s = await getBitbucketSettings()
  if (!s) throw new Error("Bitbucket is not configured")
  if (!isValidRepoSlug(repo) || !isValidRepoSlug(s.workspace)) throw new Error("Invalid Bitbucket repository")
  const res = await fetch(`https://api.bitbucket.org/2.0/repositories/${s.workspace}/${repo}/pullrequests/${pr}/comments`, {
    method: "POST",
    headers: { Authorization: bbAuth(s), "Content-Type": "application/json" },
    body: JSON.stringify({ content: { raw: body } }),
  })
  if (!res.ok) throw new Error(`Bitbucket comment failed: ${res.status}`)
  return null
}

/** Split a unified diff into per-file patches. */
export function splitUnifiedDiff(diff: string): ChangedFile[] {
  const files: ChangedFile[] = []
  for (const chunk of diff.split(/^diff --git /m).slice(1)) {
    const header = chunk.split("\n", 1)[0]
    const m = header.match(/a\/(.+?) b\/(.+)$/)
    if (!m) continue
    const status = /^new file mode/m.test(chunk)
      ? "added"
      : /^deleted file mode/m.test(chunk)
        ? "removed"
        : /^rename from/m.test(chunk)
          ? "renamed"
          : "modified"
    const at = chunk.indexOf("\n@@")
    files.push({ path: m[2], status, patch: at === -1 ? "" : chunk.slice(at + 1) })
  }
  return files
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getReader(kind: GitProviderKind, repo: string, branch: string): Promise<RepoReader> {
  if (!isValidRepoId(kind, repo)) throw new Error("Invalid repository identifier")
  if (kind === "bitbucket") {
    const s = await getBitbucketSettings()
    if (!s) throw new Error("Bitbucket is not configured")
    return bitbucketReader(s, repo, branch)
  }
  if (kind === "github") {
    const s = await getGithubSettings()
    if (!s) throw new Error("GitHub is not configured")
    return githubReader(s, repo, branch)
  }
  const s = await getGitlabSettings()
  if (!s) throw new Error("GitLab is not configured")
  return gitlabReader(s, repo, branch)
}

export async function listRepos(kind: GitProviderKind): Promise<GitRepo[]> {
  if (kind === "bitbucket") {
    const s = await getBitbucketSettings()
    if (!s) throw new Error("Bitbucket is not configured")
    return (await listBitbucketRepos(s)).map((r) => ({
      id: r.slug,
      name: r.slug,
      defaultBranch: r.mainBranch || "main",
      isPrivate: r.isPrivate,
      updatedAt: r.updatedOn || null,
      url: `https://bitbucket.org/${r.fullName}`,
    }))
  }
  if (kind === "github") {
    const s = await getGithubSettings()
    if (!s) throw new Error("GitHub is not configured")
    return githubRepos(s)
  }
  const s = await getGitlabSettings()
  if (!s) throw new Error("GitLab is not configured")
  return gitlabRepos(s)
}

export async function pullRequestFiles(kind: GitProviderKind, repo: string, pr: number): Promise<ChangedFile[]> {
  if (!isValidRepoId(kind, repo)) throw new Error("Invalid repository identifier")
  if (kind === "bitbucket") return bitbucketPrFiles(repo, pr)
  if (kind === "github") {
    const s = await getGithubSettings()
    if (!s) throw new Error("GitHub is not configured")
    return githubPrFiles(s, repo, pr)
  }
  const s = await getGitlabSettings()
  if (!s) throw new Error("GitLab is not configured")
  return gitlabMrFiles(s, repo, pr)
}

export async function commentOnPullRequest(kind: GitProviderKind, repo: string, pr: number, body: string): Promise<string | null> {
  if (!isValidRepoId(kind, repo)) throw new Error("Invalid repository identifier")
  if (kind === "bitbucket") return bitbucketComment(repo, pr, body)
  if (kind === "github") {
    const s = await getGithubSettings()
    if (!s) throw new Error("GitHub is not configured")
    return githubComment(s, repo, pr, body)
  }
  const s = await getGitlabSettings()
  if (!s) throw new Error("GitLab is not configured")
  return gitlabComment(s, repo, pr, body)
}
