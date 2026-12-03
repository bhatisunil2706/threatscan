/**
 * Verify and normalise Git host webhooks.
 *
 * GitHub:    X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(secret, body)
 * Bitbucket: X-Hub-Signature     = "sha256=" + HMAC-SHA256(secret, body)
 * GitLab:    X-Gitlab-Token      = secret
 */

import { createHmac, timingSafeEqual } from "node:crypto"
import type { GitProviderKind } from "@/lib/integrations/git-providers"
import type { PrEvent } from "@/lib/prcheck/run"

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function verifySignature(provider: GitProviderKind, secret: string, body: string, headers: Headers): boolean {
  if (!secret) return false
  if (provider === "gitlab") return safeEqual(headers.get("x-gitlab-token") ?? "", secret)
  const header = headers.get(provider === "github" ? "x-hub-signature-256" : "x-hub-signature") ?? ""
  const expected = "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex")
  return safeEqual(header, expected)
}

export type WebhookEvent =
  | { type: "pull_request"; pr: PrEvent }
  | { type: "push"; repo: string; branch: string }
  | { type: "ignored"; reason: string }

/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseEvent(provider: GitProviderKind, headers: Headers, payload: any): WebhookEvent {
  if (provider === "github") {
    const kind = headers.get("x-github-event")
    if (kind === "pull_request") {
      if (!["opened", "synchronize", "reopened", "ready_for_review"].includes(payload?.action)) {
        return { type: "ignored", reason: `pull_request ${payload?.action}` }
      }
      const pr = payload.pull_request
      return {
        type: "pull_request",
        pr: {
          provider,
          repo: String(payload.repository?.full_name ?? ""),
          prNumber: Number(pr?.number),
          headSha: String(pr?.head?.sha ?? ""),
          title: String(pr?.title ?? ""),
          url: pr?.html_url ?? null,
        },
      }
    }
    if (kind === "push") {
      return { type: "push", repo: String(payload.repository?.full_name ?? ""), branch: String(payload.ref ?? "").replace(/^refs\/heads\//, "") }
    }
    return { type: "ignored", reason: `event ${kind}` }
  }

  if (provider === "gitlab") {
    const kind = headers.get("x-gitlab-event")
    if (kind === "Merge Request Hook") {
      const a = payload?.object_attributes
      if (!["open", "reopen", "update"].includes(a?.action)) return { type: "ignored", reason: `merge_request ${a?.action}` }
      if (a?.action === "update" && !a?.oldrev) return { type: "ignored", reason: "merge request metadata update" }
      return {
        type: "pull_request",
        pr: {
          provider,
          repo: String(payload.project?.path_with_namespace ?? ""),
          prNumber: Number(a?.iid),
          headSha: String(a?.last_commit?.id ?? ""),
          title: String(a?.title ?? ""),
          url: a?.url ?? null,
        },
      }
    }
    if (kind === "Push Hook") {
      return { type: "push", repo: String(payload.project?.path_with_namespace ?? ""), branch: String(payload.ref ?? "").replace(/^refs\/heads\//, "") }
    }
    return { type: "ignored", reason: `event ${kind}` }
  }

  // Bitbucket Cloud
  const kind = headers.get("x-event-key")
  if (kind === "pullrequest:created" || kind === "pullrequest:updated") {
    const pr = payload?.pullrequest
    return {
      type: "pull_request",
      pr: {
        provider,
        repo: String(payload.repository?.full_name ?? "").split("/").pop() ?? "",
        prNumber: Number(pr?.id),
        headSha: String(pr?.source?.commit?.hash ?? ""),
        title: String(pr?.title ?? ""),
        url: pr?.links?.html?.href ?? null,
      },
    }
  }
  if (kind === "repo:push") {
    const change = payload?.push?.changes?.[0]
    return {
      type: "push",
      repo: String(payload.repository?.full_name ?? "").split("/").pop() ?? "",
      branch: String(change?.new?.name ?? ""),
    }
  }
  return { type: "ignored", reason: `event ${kind}` }
}
