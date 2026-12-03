import { NextResponse, after } from "next/server"
import { prisma } from "@/lib/prisma"
import { getBitbucketSettings } from "@/lib/integrations/bitbucket"
import {
  GIT_PROVIDERS,
  getGithubSettings,
  getGitlabSettings,
  isValidRepoId,
  type GitProviderKind,
} from "@/lib/integrations/git-providers"
import { parseEvent, verifySignature } from "@/lib/prcheck/webhooks"
import { runPrCheck } from "@/lib/prcheck/run"
import { checkDrift } from "@/lib/prcheck/drift"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"
export const maxDuration = 300

async function secretFor(provider: GitProviderKind): Promise<string> {
  if (provider === "github") return (await getGithubSettings())?.webhookSecret ?? ""
  if (provider === "gitlab") return (await getGitlabSettings())?.webhookSecret ?? ""
  return (await getBitbucketSettings())?.webhookSecret ?? ""
}

// POST /api/webhooks/git/:provider — pull-request checks and architecture-drift detection.
// Not behind the session proxy: authenticity comes from the webhook secret.
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: p } = await params
  if (!GIT_PROVIDERS.includes(p as GitProviderKind)) return NextResponse.json({ error: "Unknown provider" }, { status: 404 })
  const provider = p as GitProviderKind

  const body = await req.text()
  if (body.length > 5_000_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 })
  const secret = await secretFor(provider)
  if (!secret) return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 })
  if (!verifySignature(provider, secret, body, req.headers)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const event = parseEvent(provider, req.headers, payload)
  if (event.type === "ignored") return NextResponse.json({ ok: true, ignored: event.reason })

  if (event.type === "pull_request") {
    const pr = event.pr
    if (!isValidRepoId(provider, pr.repo) || !Number.isInteger(pr.prNumber) || pr.prNumber <= 0 || !pr.headSha) {
      return NextResponse.json({ error: "Unrecognised pull request payload" }, { status: 400 })
    }
    // Respond quickly; the check reads the diff and may call the AI provider
    after(async () => {
      try {
        await runPrCheck(pr)
      } catch (err) {
        console.error("[webhook] PR check failed:", (err as Error).message)
      }
    })
    return NextResponse.json({ ok: true, accepted: "pull_request" }, { status: 202 })
  }

  // Push: drift check for repositories whose default branch was updated
  if (!isValidRepoId(provider, event.repo)) return NextResponse.json({ ok: true, ignored: "unknown repo" })
  const repos = await prisma.projectRepository.findMany({
    where: { provider, repo: event.repo, defaultBranch: event.branch },
    select: { id: true },
  })
  if (!repos.length) return NextResponse.json({ ok: true, ignored: "not a tracked default branch" })
  after(async () => {
    for (const r of repos) {
      try {
        await checkDrift(r.id)
      } catch (err) {
        console.error("[webhook] drift check failed:", (err as Error).message)
      }
    }
  })
  return NextResponse.json({ ok: true, accepted: "push" }, { status: 202 })
}
