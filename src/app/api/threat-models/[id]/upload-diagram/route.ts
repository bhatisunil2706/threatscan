import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(req)
  const rl = rateLimit(`upload-diagram:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const threatModel = await prisma.threatModel.findFirst({
    where: { id, project: { creatorId: token.id as string } }
  })
  if (!threatModel) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const formData = await req.formData()
  const file = formData.get("file") as File | null
  if (!file) return NextResponse.json({ error: "No file uploaded" }, { status: 400 })

  const allowedTypes = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"]
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Only PNG, JPG, WEBP and SVG images are allowed" }, { status: 400 })
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large. Maximum size is 5MB" }, { status: 400 })
  }

  const bytes = await file.arrayBuffer()
  const buf = Buffer.from(bytes)

  // Validate magic bytes — never trust the client-supplied MIME type
  const isPng  = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  const isWebp = buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
                 buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  // SVG is XML text — validate by checking content rather than magic bytes
  const textContent = buf.toString("utf8").trimStart()
  const isSvg = textContent.startsWith("<svg") || textContent.startsWith("<?xml")

  if (!isPng && !isJpeg && !isWebp && !isSvg) {
    return NextResponse.json({ error: "File content does not match an allowed image format" }, { status: 400 })
  }

  // For SVG, store as a data URL using the text content directly
  if (isSvg) {
    const base64 = buf.toString("base64")
    const dataUrl = `data:image/svg+xml;base64,${base64}`
    await prisma.threatModel.update({
      where: { id },
      data: { architectureDiagram: dataUrl }
    })
    return NextResponse.json({ url: dataUrl })
  }

  const detectedType = isPng ? "image/png" : isJpeg ? "image/jpeg" : "image/webp"
  const base64 = buf.toString("base64")
  const dataUrl = `data:${detectedType};base64,${base64}`

  await prisma.threatModel.update({
    where: { id },
    data: { architectureDiagram: dataUrl }
  })

  return NextResponse.json({ url: dataUrl })
}
