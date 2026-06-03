import { NextResponse } from "next/server"
import { getAuthContext } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { extractPrdText } from "@/lib/ai/prd-extractor"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

// POST /api/prd/extract
// Stateless — extracts text from a PDF without writing to DB.
// Used by the new project wizard before a threat model record exists.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const rl = rateLimit(`prd-extract:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 })
  }

  const file = formData.get("file")
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 })
  }

  if (file.type !== "application/pdf") {
    return NextResponse.json({ error: "Only PDF files are accepted" }, { status: 400 })
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File too large. Maximum size is 10 MB." }, { status: 400 })
  }

  // Get original filename if provided
  const fileName = file instanceof File ? file.name : "document.pdf"

  try {
    const buffer = await file.arrayBuffer()
    const result = await extractPrdText(buffer)

    return NextResponse.json({
      text: result.text,
      fileName,
      pages: result.pageCount,
      charCount: result.charCount,
      sectionsFound: result.sectionsFound,
      truncated: result.truncated,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to extract PDF text"
    return NextResponse.json({ error: message }, { status: 422 })
  }
}
