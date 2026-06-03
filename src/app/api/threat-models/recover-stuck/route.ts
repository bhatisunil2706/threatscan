import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isAdmin } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

// POST /api/threat-models/recover-stuck
// Resets any ThreatModel stuck in ANALYZING for more than 10 minutes to FAILED.
// Called from the dashboard on page load so users don't see perpetually spinning records.
export async function POST(req: NextRequest) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!isAdmin(authCtx.globalRole)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 })
  }

  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)

  const { count } = await prisma.threatModel.updateMany({
    where: {
      analysisStatus: "ANALYZING",
      updatedAt: { lt: tenMinutesAgo },
    },
    data: { analysisStatus: "FAILED" },
  })

  return NextResponse.json({ recovered: count })
}
