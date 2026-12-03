/**
 * Deep-scan one repository on any connected Git host, for diagram generation.
 *
 * Wraps getReader + scanRepositoryWith and turns failures into a status code
 * and a message the UI can show.
 */

import { scanRepositoryWith, getBitbucketSettings, type ScanResult } from "@/lib/integrations/bitbucket"
import {
  GIT_PROVIDERS,
  getGithubSettings,
  getGitlabSettings,
  getReader,
  isValidRepoId,
  type GitProviderKind,
} from "@/lib/integrations/git-providers"

export const PROVIDER_LABEL: Record<GitProviderKind, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  bitbucket: "Bitbucket",
}

/** Connected Git hosts, in the order the UI offers them. */
export async function connectedProviders(): Promise<GitProviderKind[]> {
  const [gh, gl, bb] = await Promise.all([getGithubSettings(), getGitlabSettings(), getBitbucketSettings()])
  const out: GitProviderKind[] = []
  if (gh) out.push("github")
  if (gl) out.push("gitlab")
  if (bb) out.push("bitbucket")
  return out
}

/**
 * The provider a request means. An explicit provider wins; otherwise the
 * first connected host whose repository id format matches (so older clients
 * that only send a Bitbucket slug keep working).
 */
export async function resolveProvider(
  requested: string | undefined,
  repo: string
): Promise<{ ok: true; provider: GitProviderKind } | { ok: false; status: number; error: string; code?: string }> {
  const connected = await connectedProviders()
  if (connected.length === 0) {
    return {
      ok: false,
      status: 404,
      code: "GIT_NOT_CONFIGURED",
      error: "No Git host is connected. Add GitHub, GitLab or Bitbucket in Dashboard → Integrations.",
    }
  }
  if (requested) {
    if (!GIT_PROVIDERS.includes(requested as GitProviderKind)) return { ok: false, status: 400, error: "Unknown Git provider" }
    const p = requested as GitProviderKind
    if (!connected.includes(p)) {
      return { ok: false, status: 404, code: "GIT_NOT_CONFIGURED", error: `${PROVIDER_LABEL[p]} is not connected.` }
    }
    return { ok: true, provider: p }
  }
  const match = connected.find((p) => isValidRepoId(p, repo))
  return match ? { ok: true, provider: match } : { ok: false, status: 400, error: "Invalid repository identifier" }
}

export async function scanForDiagram(
  provider: GitProviderKind,
  repo: string,
  branch: string
): Promise<{ ok: true; scan: ScanResult } | { ok: false; status: number; error: string }> {
  if (!isValidRepoId(provider, repo)) return { ok: false, status: 400, error: "Invalid repository identifier" }
  try {
    const reader = await getReader(provider, repo, branch)
    // Readers report failed requests as empty results, so check access first:
    // otherwise a bad token or branch looks like a repository with no code.
    const root = await reader.listDir("")
    if (root.length === 0) {
      return {
        ok: false,
        status: 404,
        error: `Couldn't read ${repo} (branch "${branch}") on ${PROVIDER_LABEL[provider]}. Check that the token in Integrations can access this repository and that the branch exists.`,
      }
    }
    return { ok: true, scan: await scanRepositoryWith(reader, true) }
  } catch (err) {
    const msg = (err as Error).message ?? "Scan failed"
    if (/\b(401|403)\b/.test(msg)) {
      return {
        ok: false,
        status: 401,
        error: `${PROVIDER_LABEL[provider]} authentication failed. Check the token in Integrations.`,
      }
    }
    if (/\b404\b/.test(msg)) {
      return { ok: false, status: 404, error: `Repository or branch not found on ${PROVIDER_LABEL[provider]}.` }
    }
    return { ok: false, status: 502, error: `Repository scan failed: ${msg.slice(0, 300)}` }
  }
}
