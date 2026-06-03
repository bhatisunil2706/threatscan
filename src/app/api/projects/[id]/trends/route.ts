import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  // Verify project access
  const project = await prisma.project.findFirst({
    where: {
      id,
      OR: [
        { creatorId: token.id as string },
        { ownerId: token.id as string },
      ],
    },
  })

  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 })

  // Fetch all threat models for the project with threats
  const threatModels = await prisma.threatModel.findMany({
    where: { projectId: id },
    include: { threats: { select: { riskLevel: true } } },
    orderBy: { createdAt: "asc" },
  })

  // Build week buckets for last 8 weeks
  const now = new Date()
  const weeks: Array<{ week: string; CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number }> = []

  for (let i = 7; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i * 7)
    const year = d.getFullYear()
    // ISO week number approximation
    const startOfYear = new Date(year, 0, 1)
    const weekNo = Math.ceil(((d.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7)
    weeks.push({ week: `W${weekNo}`, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 })
  }

  // For each threat model, find which week bucket it falls into
  for (const tm of threatModels) {
    const tmDate = new Date(tm.createdAt)
    const ageInDays = Math.floor((now.getTime() - tmDate.getTime()) / 86400000)
    if (ageInDays > 56) continue // older than 8 weeks

    const weekIndex = 7 - Math.floor(ageInDays / 7)
    const bucket = weeks[weekIndex]
    if (!bucket) continue

    for (const threat of tm.threats) {
      const level = threat.riskLevel as "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
      if (level in bucket) bucket[level]++
    }
  }

  return NextResponse.json({ weeks })
}
