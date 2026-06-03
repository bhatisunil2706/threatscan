import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const addThreatSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10).max(2000),
  strideCategory: z.enum([
    "SPOOFING",
    "TAMPERING",
    "REPUDIATION",
    "INFORMATION_DISCLOSURE",
    "DENIAL_OF_SERVICE",
    "ELEVATION_OF_PRIVILEGE",
  ]),
  affectedComponent: z.string().min(1).max(200),
  riskLevel: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  likelihood: z.enum(["High", "Medium", "Low"]),
  impact: z.enum(["High", "Medium", "Low"]),
  mitigation: z.string().min(10).max(2000),
})

// POST /api/threat-models/[id]/threats — add a manual threat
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

  // Verify threat model exists and belongs to this user's project
  const threatModel = await prisma.threatModel.findFirst({
    where: { id, project: { creatorId: token.id as string } },
  })
  if (!threatModel) return NextResponse.json({ error: "Threat model not found" }, { status: 404 })

  const body = await req.json()
  const parsed = addThreatSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const threat = await prisma.threat.create({
    data: {
      ...parsed.data,
      threatModelId: id,
      isManual: true,
    },
    include: { assignee: { select: { id: true, name: true, email: true } } },
  })

  return NextResponse.json({ threat }, { status: 201 })
}
