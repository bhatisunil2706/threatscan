/**
 * resolve-provider.ts
 *
 * Single source of truth for which AI provider + credentials to use.
 *
 * Configuration is managed exclusively via Dashboard → Integrations (Admin only).
 * Credentials are stored in the database — no env-var fallback.
 */

import { prisma } from "@/lib/prisma"

export type ResolvedProvider = {
  provider: "openai" | "anthropic" | "github-copilot"
  apiKey: string
  model: string | null
}

export async function resolveAIProvider(): Promise<ResolvedProvider> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = await prisma.integration.findFirst({
    where: { projectId: null, type: "AI_PROVIDER" as any, enabled: true },
  })

  if (row?.settings) {
    const s = row.settings as Record<string, string>
    const provider = s.provider as ResolvedProvider["provider"] | undefined
    const apiKey   = s.apiKey ?? ""

    if (provider && apiKey) {
      return { provider, apiKey, model: s.model || null }
    }
  }

  throw new Error(
    "No AI provider connected. An admin must connect one via Dashboard → Integrations → AI Provider."
  )
}
