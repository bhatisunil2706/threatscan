/**
 * Provider-neutral structured output.
 *
 * Anthropic: a single forced tool call whose input_schema is the JSON schema.
 * OpenAI-style APIs: response_format json_schema (strict), falling back to
 * json_object for endpoints that don't support schemas.
 * Every response is validated with zod; one retry is made with the validation
 * error so the model can correct itself.
 */

import OpenAI from "openai"
import Anthropic from "@anthropic-ai/sdk"
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk"
import type { ZodType } from "zod"
import { resolveAIProvider, type ResolvedProvider } from "@/lib/ai/resolve-provider"

export type JsonSchema = Record<string, unknown>

export type StructuredRequest<T> = {
  name: string                 // tool / schema name, [a-zA-Z0-9_-]
  description: string
  system: string
  user: string
  schema: JsonSchema           // strict-compatible: every property required, additionalProperties false
  validate: ZodType<T>
  maxTokens?: number
}

const DEFAULT_MODEL: Record<string, string> = {
  openai: process.env.DEFAULT_OPENAI_MODEL || "gpt-4o",
  "github-copilot": process.env.DEFAULT_OPENAI_MODEL || "gpt-4o",
  anthropic: process.env.DEFAULT_ANTHROPIC_MODEL || "claude-opus-4-5",
  // Local and self-hosted models have no sensible default; admins set the model
  ollama: process.env.DEFAULT_OLLAMA_MODEL || "llama3.1",
}

/** The slice of the Messages API we use; shared by the direct and Bedrock clients (different SDK versions). */
type MessagesClient = {
  messages: {
    create(body: Record<string, unknown>): Promise<{ content: Array<{ type: string; text?: string; input?: unknown }> }>
  }
}

/** Providers that speak the Anthropic Messages API. */
function anthropicClient(p: ResolvedProvider): MessagesClient {
  if (p.provider === "bedrock") {
    // Credentials come from the standard AWS chain (env, profile, instance/task role)
    return new AnthropicBedrock({ awsRegion: p.options?.region || process.env.AWS_REGION || "us-east-1" }) as unknown as MessagesClient
  }
  return new Anthropic({ apiKey: p.apiKey }) as unknown as MessagesClient
}

function anthropicModel(p: ResolvedProvider): string {
  if (p.provider === "bedrock" && !p.model) throw new Error("Set a Bedrock model ID in Integrations → AI Provider")
  return p.model || DEFAULT_MODEL.anthropic
}

type Message = { role: "user" | "assistant"; content: string }

async function callAnthropic(p: ResolvedProvider, req: StructuredRequest<unknown>, messages: Message[]): Promise<unknown> {
  const client = anthropicClient(p)
  const res = await client.messages.create({
    model: anthropicModel(p),
    max_tokens: req.maxTokens ?? 8000,
    system: req.system,
    messages,
    tools: [
      {
        name: req.name,
        description: req.description,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        input_schema: req.schema as any,
      },
    ],
    tool_choice: { type: "tool", name: req.name },
  })
  const block = res.content.find((b) => b.type === "tool_use")
  if (!block) throw new Error("Model returned no structured result")
  return block.input
}

function openAIClient(p: ResolvedProvider): OpenAI {
  if (p.provider === "github-copilot") {
    return new OpenAI({
      apiKey: p.apiKey,
      baseURL: "https://api.githubcopilot.com",
      defaultHeaders: { "Editor-Version": "vscode/1.85.0", "Copilot-Integration-Id": "vscode-chat" },
    })
  }
  if (p.provider === "ollama") {
    const base = (p.baseURL || "http://localhost:11434").replace(/\/+$/, "")
    return new OpenAI({ apiKey: p.apiKey || "ollama", baseURL: base.endsWith("/v1") ? base : `${base}/v1` })
  }
  return new OpenAI({ apiKey: p.apiKey || "none", ...(p.baseURL ? { baseURL: p.baseURL } : {}) })
}

async function callOpenAI(p: ResolvedProvider, req: StructuredRequest<unknown>, messages: Message[]): Promise<unknown> {
  const client = openAIClient(p)
  const model = p.model || DEFAULT_MODEL[p.provider] || DEFAULT_MODEL.openai
  if (p.provider === "openai-compatible" && !p.model) throw new Error("Set a model name in Integrations → AI Provider")
  const chat = [{ role: "system" as const, content: req.system }, ...messages]
  const useSchema = p.provider !== "github-copilot"
  let content: string | null | undefined
  try {
    const res = await client.chat.completions.create({
      model,
      messages: chat,
      max_tokens: req.maxTokens ?? 8000,
      temperature: 0.2,
      response_format: useSchema
        ? { type: "json_schema", json_schema: { name: req.name, schema: req.schema, strict: true } }
        : { type: "json_object" },
    })
    content = res.choices[0]?.message?.content
  } catch (err) {
    // Some OpenAI-compatible servers reject json_schema; retry with plain JSON mode
    if (!useSchema || !/response_format|json_schema/i.test(String((err as Error).message))) throw err
    const res = await client.chat.completions.create({
      model,
      messages: [
        ...chat,
        { role: "user", content: `Return JSON matching this schema:\n${JSON.stringify(req.schema)}` },
      ],
      max_tokens: req.maxTokens ?? 8000,
      temperature: 0.2,
      response_format: { type: "json_object" },
    })
    content = res.choices[0]?.message?.content
  }
  if (!content) throw new Error("Empty response from model")
  return JSON.parse(content.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim())
}

export type ProviderCall = (p: ResolvedProvider, req: StructuredRequest<unknown>, messages: Message[]) => Promise<unknown>

const CALLERS: Record<string, ProviderCall> = {
  anthropic: callAnthropic,
  bedrock: callAnthropic,
  openai: callOpenAI,
  "github-copilot": callOpenAI,
  ollama: callOpenAI,
  "openai-compatible": callOpenAI,
}

export const SUPPORTED_PROVIDERS = Object.keys(CALLERS)

/** Register another provider (used by phase-4 providers such as Bedrock). */
export function registerProvider(name: string, call: ProviderCall) {
  CALLERS[name] = call
}

export async function generateStructured<T>(
  req: StructuredRequest<T>,
  provider?: ResolvedProvider
): Promise<{ data: T; provider: string; model: string | null }> {
  const p = provider ?? (await resolveAIProvider())
  const call = CALLERS[p.provider]
  if (!call) throw new Error(`Unsupported AI provider: ${p.provider}`)

  const messages: Message[] = [{ role: "user", content: req.user }]
  let lastError = ""
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: unknown
    try {
      raw = await call(p, req as StructuredRequest<unknown>, messages)
    } catch (err) {
      if (err instanceof SyntaxError) {
        lastError = `Your previous reply was not valid JSON (${err.message}).`
        messages.push({ role: "assistant", content: "(invalid JSON)" }, { role: "user", content: `${lastError} Reply again with valid JSON only.` })
        continue
      }
      throw err
    }
    const parsed = req.validate.safeParse(raw)
    if (parsed.success) return { data: parsed.data, provider: p.provider, model: p.model }
    lastError = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ")
    messages.push(
      { role: "assistant", content: JSON.stringify(raw).slice(0, 4000) },
      { role: "user", content: `That result did not match the schema (${lastError}). Return a corrected result.` }
    )
  }
  throw new Error(`Model output did not match the expected schema: ${lastError}`)
}

/**
 * Free-form JSON generation for older features (TM checker, diagrams, topology
 * suggestions) that build their own prompts. Works with every provider.
 */
export async function generateJson(
  opts: { system?: string; prompt: string; maxTokens?: number },
  provider?: ResolvedProvider
): Promise<unknown> {
  const p = provider ?? (await resolveAIProvider())
  if (p.provider === "anthropic" || p.provider === "bedrock") {
    const client = anthropicClient(p)
    const res = await client.messages.create({
      model: anthropicModel(p),
      max_tokens: opts.maxTokens ?? 4096,
      ...(opts.system ? { system: opts.system } : {}),
      messages: [{ role: "user", content: opts.prompt }],
    })
    const text = res.content.find((b) => b.type === "text")?.text ?? ""
    return JSON.parse(text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim())
  }
  if (!CALLERS[p.provider]) throw new Error(`Unsupported AI provider: ${p.provider}`)
  const client = openAIClient(p)
  const model = p.model || DEFAULT_MODEL[p.provider] || DEFAULT_MODEL.openai
  const res = await client.chat.completions.create({
    model,
    messages: [
      ...(opts.system ? [{ role: "system" as const, content: opts.system }] : []),
      { role: "user" as const, content: opts.prompt },
    ],
    max_tokens: opts.maxTokens ?? 4096,
    temperature: 0.2,
    response_format: { type: "json_object" },
  })
  const content = res.choices[0]?.message?.content ?? ""
  return JSON.parse(content.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim())
}
