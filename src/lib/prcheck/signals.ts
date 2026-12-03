/**
 * Deterministic risk signals from a pull request's changed files.
 *
 * Keys match the TM Checker's signal list so the same AI checker can judge
 * them. Only added lines are inspected, so removing an auth check is caught by
 * the file-path rules rather than by content.
 */

import type { ChangedFile } from "@/lib/integrations/git-providers"

export type SignalKey =
  | "handles_pii"
  | "processes_payments"
  | "auth_changes"
  | "new_api_endpoint"
  | "new_third_party"
  | "file_uploads"
  | "data_retention"
  | "privileged_context"
  | "crypto_changes"
  | "new_env_secrets"
  | "infra_changes"
  | "ai_usage"

export const SIGNAL_LABELS: Record<SignalKey, string> = {
  handles_pii: "Handles personal data",
  processes_payments: "Payments or financial data",
  auth_changes: "Authentication / authorization changes",
  new_api_endpoint: "New or changed API endpoints",
  new_third_party: "New third-party dependency or service",
  file_uploads: "File uploads or user-generated content",
  data_retention: "Schema, retention or audit-log changes",
  privileged_context: "Admin or privileged functionality",
  crypto_changes: "Cryptography or key handling",
  new_env_secrets: "New secrets or environment configuration",
  infra_changes: "Infrastructure / deployment changes",
  ai_usage: "LLM or ML usage",
}

export type Signal = { key: SignalKey; evidence: string[] }

type Rule = { key: SignalKey; path?: RegExp; added?: RegExp }

const RULES: Rule[] = [
  { key: "auth_changes", path: /(^|\/)(auth|authn|authz|login|session|sso|oauth|permissions?|rbac|policies|middleware|proxy)[\w.-]*(\/|\.)/i },
  { key: "auth_changes", added: /\b(jwt|jsonwebtoken|passport|bcrypt|argon2|oauth|openid|saml|getServerSession|next-auth|authorize|isAdmin|hasRole|requireAuth|@PreAuthorize|@login_required|permission_classes)\b/i },
  { key: "new_api_endpoint", path: /(^|\/)(routes?|controllers?|handlers?|endpoints?|api)\/|route\.(ts|js)$|\.proto$|openapi\.(ya?ml|json)$/i },
  { key: "new_api_endpoint", added: /\b(app|router|server)\.(get|post|put|patch|delete)\s*\(|@(Get|Post|Put|Patch|Delete|RequestMapping)Mapping?\b|@app\.(get|post|route)\b|export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/ },
  { key: "handles_pii", added: /\b(email|phone(_?number)?|date_?of_?birth|dob|ssn|national_?id|passport|address|first_?name|last_?name|gender|health|diagnosis)\b/i },
  { key: "processes_payments", added: /\b(stripe|braintree|adyen|paypal|card_?number|cvv|iban|payment_?intent|charge|refund)\b/i },
  { key: "new_third_party", path: /(^|\/)(package\.json|requirements[\w.-]*\.txt|pyproject\.toml|go\.mod|pom\.xml|build\.gradle(\.kts)?|Gemfile|Cargo\.toml|composer\.json)$/ },
  { key: "new_third_party", added: /https:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+\.[a-z]{2,}/i },
  { key: "file_uploads", added: /\b(multer|formidable|busboy|multipart|upload|FileField|UploadFile|putObject|presigned)\b/i },
  { key: "data_retention", path: /(^|\/)(migrations?|schema\.prisma|models?)\/|\.sql$|schema\.prisma$/i },
  { key: "data_retention", added: /\b(retention|ttl|purge|soft_?delete|deleted_?at|audit_?log)\b/i },
  { key: "privileged_context", path: /(^|\/)(admin|internal|backoffice|ops)\//i },
  { key: "privileged_context", added: /\b(sudo|privileged:\s*true|runAsUser:\s*0|cron|@Scheduled|celery\.task)\b/i },
  { key: "crypto_changes", added: /\b(crypto\.|createCipher|createHash|AES|RSA|HMAC|kms|encrypt|decrypt|sign\(|verify\(|private_?key|x509)\b/ },
  { key: "new_env_secrets", path: /(^|\/)\.env[\w.-]*$|(^|\/)secrets?[\w.-]*\.(ya?ml|json)$/i },
  { key: "new_env_secrets", added: /\b(process\.env\.[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)|os\.environ\[?["'][A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)|[A-Z0-9_]*(API_KEY|SECRET|TOKEN|PASSWORD)\s*=)/ },
  { key: "infra_changes", path: /\.tf$|(^|\/)(k8s|kubernetes|helm|charts|deploy|infra)\/|Dockerfile$|docker-compose[\w.-]*\.ya?ml$|\.github\/workflows\/|\.gitlab-ci\.yml$|bitbucket-pipelines\.yml$/i },
  { key: "ai_usage", added: /\b(openai|anthropic|langchain|llama_?index|bedrock|vertexai|ollama|embeddings?|vector_?store|chat\.completions|messages\.create)\b/i },
]

const IGNORED = /(^|\/)(node_modules|vendor|dist|build|\.next)\/|\.(lock|min\.js|map|snap|svg|png|jpe?g|gif)$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i
const DOCS_OR_TESTS = /\.(md|mdx|txt|rst)$|(^|\/)(docs?|__tests__|tests?|spec|e2e)\/|\.(test|spec)\.[jt]sx?$/i

function addedLines(patch: string): string {
  return patch
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1))
    .join("\n")
}

export function detectSignals(files: ChangedFile[]): { signals: Signal[]; considered: number; docsOnly: boolean } {
  const relevant = files.filter((f) => !IGNORED.test(f.path))
  const code = relevant.filter((f) => !DOCS_OR_TESTS.test(f.path))
  const found = new Map<SignalKey, Set<string>>()
  for (const f of code) {
    const added = addedLines(f.patch)
    for (const r of RULES) {
      const hit = (r.path && r.path.test(f.path)) || (r.added && added && r.added.test(added))
      if (!hit) continue
      const set = found.get(r.key) ?? new Set<string>()
      if (set.size < 5) set.add(f.path)
      found.set(r.key, set)
    }
  }
  return {
    signals: [...found.entries()].map(([key, ev]) => ({ key, evidence: [...ev] })),
    considered: code.length,
    docsOnly: relevant.length > 0 && code.length === 0,
  }
}

/** Verdict without AI, used when no provider is configured or the AI call fails. */
export function ruleVerdict(signals: Signal[]): "REQUIRED" | "RECOMMENDED" | "NOT_REQUIRED" {
  const keys = new Set(signals.map((s) => s.key))
  const required: SignalKey[] = ["auth_changes", "processes_payments", "crypto_changes", "privileged_context", "ai_usage"]
  if (required.some((k) => keys.has(k))) return "REQUIRED"
  if (keys.has("handles_pii") && (keys.has("new_api_endpoint") || keys.has("data_retention") || keys.has("new_third_party"))) return "REQUIRED"
  return keys.size ? "RECOMMENDED" : "NOT_REQUIRED"
}
