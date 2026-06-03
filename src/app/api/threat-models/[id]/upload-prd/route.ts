import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { extractPrdText } from "@/lib/ai/prd-extractor"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

// POST /api/threat-models/[id]/upload-prd
// Upload or replace a PRD PDF for an existing threat model.
// Extracts text and persists prdContent + prdFileName to the threat model record.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  // Verify ownership via project
  const threatModel = await prisma.threatModel.findFirst({
    where: { id, project: { creatorId: token.id as string } },
  })
  if (!threatModel) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }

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

  const fileName = file instanceof File ? file.name : "document.pdf"

  try {
    const buffer = await file.arrayBuffer()
    const result = await extractPrdText(buffer)

    await prisma.threatModel.update({
      where: { id },
      data: {
        prdContent: result.text,
        prdFileName: fileName,
      },
    })

    return NextResponse.json({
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
