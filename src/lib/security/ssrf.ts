/**
 * src/lib/security/ssrf.ts
 *
 * SSRF (Server-Side Request Forgery) protection utilities.
 * Validates that user-provided URLs are safe before the server fetches them.
 */

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,       // 127.x.x.x loopback
  /^10\.\d+\.\d+\.\d+$/,         // RFC 1918 Class A
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/, // RFC 1918 Class B
  /^192\.168\.\d+\.\d+$/,        // RFC 1918 Class C
  /^169\.254\.\d+\.\d+$/,        // Link-local / AWS IMDS
  /^fd[0-9a-f]{2}:/i,            // IPv6 ULA
  /^::1$/,                        // IPv6 loopback
  /^\[::1\]$/,
  /^0\.\d+\.\d+\.\d+$/,          // 0.x.x.x
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+$/, // RFC 6598 shared address
]

export type SsrfValidationResult =
  | { ok: true; url: string }
  | { ok: false; reason: string }

/**
 * Validates a user-supplied URL against SSRF risks.
 *
 * Rules:
 * - Must be a valid URL
 * - Scheme must be https (no http, file, ftp, etc.)
 * - Hostname must not resolve to a private/loopback/link-local IP range
 * - For Jira: must use https:// (Atlassian cloud always uses https)
 *
 * Note: This performs hostname-level checks only. DNS rebinding is a residual
 * risk that should be mitigated with network-level egress controls.
 */
export function validateSafeUrl(
  rawUrl: string,
  opts: { allowedHostSuffix?: string; requireHttps?: boolean } = {}
): SsrfValidationResult {
  const { allowedHostSuffix, requireHttps = true } = opts

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return { ok: false, reason: "Invalid URL format" }
  }

  if (requireHttps && parsed.protocol !== "https:") {
    return { ok: false, reason: "URL must use HTTPS" }
  }

  if (!["https:", "http:"].includes(parsed.protocol)) {
    return { ok: false, reason: `Disallowed URL scheme: ${parsed.protocol}` }
  }

  // Strip port for hostname check
  const hostname = parsed.hostname.toLowerCase()

  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(hostname)) {
      return { ok: false, reason: "URL resolves to a private or reserved IP address" }
    }
  }

  if (allowedHostSuffix && !hostname.endsWith(allowedHostSuffix)) {
    return { ok: false, reason: `URL host must end with ${allowedHostSuffix}` }
  }

  return { ok: true, url: parsed.toString() }
}

/**
 * Validates a Jira instance URL.
 * Allows any HTTPS URL (self-hosted Jira or Atlassian cloud).
 */
export function validateJiraUrl(rawUrl: string): SsrfValidationResult {
  return validateSafeUrl(rawUrl, { requireHttps: true })
}

/**
 * Validates a Slack Incoming Webhook URL.
 * Must be https://hooks.slack.com/
 */
export function validateSlackWebhookUrl(rawUrl: string): SsrfValidationResult {
  const result = validateSafeUrl(rawUrl, { requireHttps: true })
  if (!result.ok) return result
  const parsed = new URL(rawUrl)
  if (!parsed.hostname.endsWith("hooks.slack.com")) {
    return { ok: false, reason: "Slack webhook URL must be at hooks.slack.com" }
  }
  return { ok: true, url: parsed.toString() }
}
