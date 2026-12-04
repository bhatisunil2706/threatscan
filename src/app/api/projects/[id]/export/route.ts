import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'

// GET /api/projects/[id]/export?format=json|csv

/** A quoted CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @, tab, CR) gets a leading quote. */
function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const format = req.nextUrl.searchParams.get("format") || "json"

  const project = await prisma.project.findFirst({
    where: { id, creatorId: token.id as string },
    include: {
      threatModels: {
        include: { threats: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  })

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  // Build filename: {threatModelName}_{YYYY-MM-DD}_{HH-MM}
  const tmName = project.threatModels[0]?.name ?? project.name
  const now = new Date()
  const date = now.toISOString().slice(0, 10)
  const time = now.toTimeString().slice(0, 5).replace(":", "-")
  const safeName = (tmName + `_${date}_${time}`).replace(/[^a-z0-9_\-]/gi, "_").replace(/_+/g, "_")

  if (format === "csv") {
    const threats = project.threatModels[0]?.threats ?? []
    const rows = [
      ["Title", "STRIDE Category", "Affected Component", "Risk Level", "Likelihood", "Impact", "Mitigation", "Status"],
      ...threats.map((t) => [
        csvText(t.title),
        t.strideCategory,
        csvText(t.affectedComponent),
        t.riskLevel,
        t.likelihood,
        t.impact,
        csvText(t.mitigation),
        t.mitigationStatus,
      ]),
    ]
    const csv = rows.map((r) => r.join(",")).join("\n")

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${safeName}.csv"`,
      },
    })
  }

  // Default JSON export
  return new NextResponse(JSON.stringify({ project, exportedAt: new Date().toISOString() }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${safeName}.json"`,
    },
  })
}
