/**
 * Slack Incoming Webhook helper.
 * Each project stores its Slack webhook URL in Integration.settings.webhookUrl.
 * Call notifySlack() from any server-side code after fetching the integration.
 */

export type SlackEvent =
  | "analysis_complete"
  | "critical_threat"
  | "mitigation_change"
  | "architecture_drift"

interface SlackNotifyOptions {
  webhookUrl: string
  event: SlackEvent
  projectName: string
  projectUrl?: string
  /** For analysis_complete */
  threatCount?: number
  criticalCount?: number
  highCount?: number
  /** For critical_threat */
  threatTitle?: string
  threatRisk?: string
  threatComponent?: string
  /** For mitigation_change */
  newStatus?: string
  /** For architecture_drift: one line per change */
  driftLines?: string[]
  repo?: string
}

export async function notifySlack(opts: SlackNotifyOptions): Promise<void> {
  const { webhookUrl, event, projectName, projectUrl } = opts

  let text = ""
  let color = "#0052CC"

  if (event === "analysis_complete") {
    const { threatCount = 0, criticalCount = 0, highCount = 0 } = opts
    color = criticalCount > 0 ? "#FF0000" : highCount > 0 ? "#FF8800" : "#36A64F"
    text = `*Threat analysis complete* for *${projectName}*\n` +
      `${threatCount} threat(s) found — ${criticalCount} critical, ${highCount} high.\n` +
      `<${projectUrl}|View report>`
  } else if (event === "critical_threat") {
    color = "#FF0000"
    text = `:rotating_light: *Critical threat detected* in *${projectName}*\n` +
      `*${opts.threatTitle}* (${opts.threatRisk}) — ${opts.threatComponent}\n` +
      `<${projectUrl}|View project>`
  } else if (event === "mitigation_change") {
    color = "#36A64F"
    text = `*Mitigation status updated* in *${projectName}*\n` +
      `Threat: *${opts.threatTitle}* → ${opts.newStatus}\n` +
      `<${projectUrl}|View project>`
  } else if (event === "architecture_drift") {
    color = "#FF8800"
    text = `:construction: *Architecture changed* in *${opts.repo}* (project *${projectName}*)\n` +
      (opts.driftLines ?? []).slice(0, 8).map((l) => `• ${l}`).join("\n") +
      `\nThe threat model may be out of date. <${projectUrl}|Review the data-flow diagram>`
  }

  const payload = {
    attachments: [
      {
        color,
        text,
        footer: "ThreatScan",
        ts: Math.floor(Date.now() / 1000),
      },
    ],
  }

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  } catch {
    // Non-fatal — log but don't throw
    console.error("[Slack] Failed to send notification")
  }
}

/**
 * Convenience: fetch the enabled Slack integration for a project and fire a notification.
 * Safe to call server-side; silently skips if no Slack integration configured.
 */
export async function notifySlackForProject(
  prisma: import("@prisma/client").PrismaClient,
  projectId: string,
  opts: Omit<SlackNotifyOptions, "webhookUrl">
): Promise<void> {
  try {
    // Try project-level first, then fall back to global (projectId = null)
    let integration = await prisma.integration.findFirst({
      where: { projectId, type: "SLACK" },
    })
    if (!integration || !integration.enabled) {
      integration = await prisma.integration.findFirst({
        where: { projectId: null, type: "SLACK" },
      })
    }
    if (!integration || !integration.enabled) return
    const settings = integration.settings as Record<string, string>
    if (!settings.webhookUrl) return
    const appBase = process.env.NEXTAUTH_URL || "http://localhost:3000"
    const projectUrl = `${appBase}/dashboard/projects/${projectId}`
    await notifySlack({
      webhookUrl: settings.webhookUrl,
      projectUrl,
      ...opts,
    })
  } catch {
    console.error("[Slack] notifySlackForProject failed")
  }
}
