/**
 * Golden-model evaluation for the analysis engine.
 *
 *   npx tsx scripts/eval-analysis.ts                 # library only (no AI, no DB)
 *   EVAL_PROVIDER=anthropic EVAL_API_KEY=... [EVAL_MODEL=...] \
 *     npx tsx scripts/eval-analysis.ts --ai          # with AI review
 *
 * Each fixture in scripts/eval/*.json lists threats a reviewer expects
 * ("expected") and ones that must not appear ("mustNot"), by library pattern
 * id and element name. Reports recall and false positives per fixture.
 */

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { buildDraftDfd, type DraftInput } from "@/lib/analysis/dfd"
import { runAnalysis, type AnalysisContext } from "@/lib/analysis/engine"
import { ALL_FRAMEWORKS, type Framework } from "@/lib/analysis/library"

type Expect = { pattern: string; element: string }
type Fixture = {
  name: string
  frameworks?: Framework[]
  context: AnalysisContext
  input: DraftInput
  expected: Expect[]
  mustNot?: Expect[]
}

const useAI = process.argv.includes("--ai")
const provider = useAI
  ? {
      provider: process.env.EVAL_PROVIDER ?? "anthropic",
      apiKey: process.env.EVAL_API_KEY ?? "",
      model: process.env.EVAL_MODEL ?? null,
      baseURL: process.env.EVAL_BASE_URL,
    }
  : undefined
if (useAI && !provider?.apiKey && provider?.provider !== "ollama") {
  console.error("Set EVAL_API_KEY (and EVAL_PROVIDER) to run with --ai")
  process.exit(1)
}

async function main() {
const dir = join(process.cwd(), "scripts", "eval")
let failures = 0

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const fx = JSON.parse(readFileSync(join(dir, file), "utf8")) as Fixture
  const dfd = buildDraftDfd(fx.input)
  const frameworks = fx.frameworks ?? ALL_FRAMEWORKS
  const result = await runAnalysis(dfd, fx.context, { frameworks, mode: useAI ? "ai" : "library", provider })
  const found = new Set(
    result.threats.map((t) => `${t.libraryId}|${t.affectedComponent.replace(/ \(.*\)$/, "").toLowerCase()}`)
  )
  const key = (e: Expect) => `${e.pattern}|${e.element.toLowerCase()}`
  const missing = fx.expected.filter((e) => !found.has(key(e)))
  const wrong = (fx.mustNot ?? []).filter((e) => found.has(key(e)))
  const recall = (fx.expected.length - missing.length) / Math.max(1, fx.expected.length)
  console.log(`\n${fx.name}  [${file}]`)
  console.log(`  threats: ${result.threats.length}  stats: ${JSON.stringify(result.stats)}`)
  console.log(`  recall: ${(recall * 100).toFixed(0)}%  false positives: ${wrong.length}`)
  for (const m of missing) console.log(`  MISSING  ${m.pattern} on ${m.element}`)
  for (const w of wrong) console.log(`  UNWANTED ${w.pattern} on ${w.element}`)
  if (missing.length || wrong.length) failures++
}

console.log(failures ? `\n${failures} fixture(s) below target` : "\nAll fixtures pass")
process.exit(failures ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
