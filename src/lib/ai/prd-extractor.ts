/**
 * PRD Extractor — extracts and structures text from a PRD PDF using unpdf.
 * Alpine-safe: no native binaries required.
 */

import { getDocumentProxy, extractText } from "unpdf"

const MAX_CHARS = 40_000

// Sections we try to identify in PRDs for structured extraction
const SECTION_KEYWORDS = [
  "system overview",
  "user roles",
  "personas",
  "functional requirements",
  "data",
  "storage",
  "integrations",
  "external services",
  "authentication",
  "authorization",
  "compliance",
  "regulatory",
  "deployment",
  "infrastructure",
  "risks",
  "assumptions",
]

export type PrdExtractResult = {
  text: string
  charCount: number
  pageCount: number
  sectionsFound: string[]
  truncated: boolean
}

export async function extractPrdText(buffer: ArrayBuffer): Promise<PrdExtractResult> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer))
  const pageCount = pdf.numPages

  const { text: rawText } = await extractText(pdf, { mergePages: true })

  // Reject image-only PDFs
  const trimmed = rawText.trim()
  if (trimmed.length < 100) {
    throw new Error(
      "Could not extract text from this PDF. It may be a scanned image-only document. " +
        "Please use a text-based PDF or copy-paste the content."
    )
  }

  // Identify which PRD sections are present (case-insensitive)
  const lower = trimmed.toLowerCase()
  const sectionsFound = SECTION_KEYWORDS.filter((kw) => lower.includes(kw))

  // Truncate to fit GPT-4o context window alongside the STRIDE prompt
  const truncated = trimmed.length > MAX_CHARS
  const text = truncated ? trimmed.slice(0, MAX_CHARS) : trimmed

  return {
    text,
    charCount: text.length,
    pageCount,
    sectionsFound,
    truncated,
  }
}
