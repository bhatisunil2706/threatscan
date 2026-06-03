import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const userId = token.id as string

  const [projectCount, threatCount] = await Promise.all([
    prisma.project.count({ where: { creatorId: userId } }),
    prisma.threat.count({
      where: {
        mitigationStatus: { in: ["OPEN", "IN_PROGRESS"] },
        threatModel: { project: { creatorId: userId } },
      },
    }),
  ])

  const teamCount = 0

  // Risk trend: ratio of critical+high to total threats
  const totalThreats = await prisma.threat.count({
    where: { threatModel: { project: { creatorId: userId } } },
  })
  const criticalHigh = await prisma.threat.count({
    where: {
      riskLevel: { in: ["CRITICAL", "HIGH"] },
      threatModel: { project: { creatorId: userId } },
    },
  })

  const riskTrend =
    totalThreats > 0 ? Math.round((criticalHigh / totalThreats) * 100) + "%" : "-"

  return NextResponse.json({ projectCount, threatCount, teamCount, riskTrend })
}
