import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { analyzeThreatModel } from "@/lib/analysis/run"
import { getAuthContext, isReadOnly } from "@/lib/auth/rbac"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import type { NextRequest } from "next/server"

export const dynamic = 'force-dynamic'
export const maxDuration = 300 // 5 minutes — STRIDE analysis can take 90-120s for large systems

const createThreatModelSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(1).max(200).optional(),
  systemDescription: z.string().min(50),
  techStack: z.array(z.string()).min(1),
  dataClassification: z.array(z.string()),
  userRoles: z.array(z.string()).min(1),
  externalDeps: z.array(z.string()),
  complianceReqs: z.array(z.string()),
  deploymentModel: z.record(z.string(), z.string()),
  networkTopology: z.object({
    services: z.array(z.object({
      name: z.string(),
      type: z.string(),
      internetFacing: z.boolean(),
      auth: z.string(),
      description: z.string(),
    })),
    connections: z.array(z.object({
      from: z.string(),
      to: z.string(),
      protocol: z.string(),
      dataTransferred: z.string(),
      encrypted: z.boolean(),
    })),
  }).optional(),
  dataFlowDiagram: z.string().optional(),
  architectureDiagram: z.string().optional(), // URL or base64 data URL
  prdContent: z.string().max(40000).optional(),
  prdFileName: z.string().optional(),
  authMechanisms: z.array(z.string()).optional(),
})

// POST /api/threat-models — create a threat model and trigger AI analysis
export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const rl = rateLimit(`threat-models:${ip}`, { limit: 10, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: "Request body too large or malformed. If you uploaded a diagram, try a smaller image." },
      { status: 400 }
    )
  }
  const parsed = createThreatModelSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    )
  }

  const { projectId, ...modelData } = parsed.data

  // Verify project ownership
  const project = await prisma.project.findFirst({
    where: { id: projectId, creatorId: token.id as string },
  })

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 })
  }

  // Create threat model record (initially ANALYZING)
  const threatModel = await prisma.threatModel.create({
    data: {
      projectId,
      name: parsed.data.name || "Initial Analysis",
      createdById: token.id as string,
      systemDescription: modelData.systemDescription,
      techStack: modelData.techStack,
      dataClassification: modelData.dataClassification,
      userRoles: modelData.userRoles,
      externalDeps: modelData.externalDeps,
      complianceReqs: modelData.complianceReqs,
      deploymentModel: modelData.deploymentModel as Record<string, string>,
      dataFlowDiagram: modelData.dataFlowDiagram,
      architectureDiagram: modelData.architectureDiagram,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      networkTopology: modelData.networkTopology ? (modelData.networkTopology as any) : undefined,
      prdContent: modelData.prdContent,
      prdFileName: modelData.prdFileName,
      authMechanisms: modelData.authMechanisms ?? [],
      analysisStatus: "ANALYZING",
    },
  })

  try {
    // Analyse the draft data-flow diagram built from the form (STRIDE engine).
    // People can then review the diagram, confirm it and re-run with more engines.
    await analyzeThreatModel(threatModel.id)

    const completed = await prisma.threatModel.findUnique({
      where: { id: threatModel.id },
      include: { threats: true },
    })

    return NextResponse.json({ threatModel: completed }, { status: 201 })
  } catch (error) {
    console.error("AI analysis failed:", error)

    await prisma.threatModel.update({
      where: { id: threatModel.id },
      data: { analysisStatus: "FAILED" },
    })

    return NextResponse.json(
      {
        error: "AI analysis failed. Please check your API key configuration.",
        threatModelId: threatModel.id,
      },
      { status: 500 }
    )
  }
}
