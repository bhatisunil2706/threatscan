import { NextResponse } from "next/server"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAuthContext, canAccessProject, isReadOnly } from "@/lib/auth/rbac"
import { dfdSchema, mergeDfd } from "@/lib/analysis/dfd"
import { dfdFor, frameworksFrom } from "@/lib/analysis/run"
import { IMPORT_KINDS, parseImport } from "@/lib/inputs"
import { rateLimit } from "@/lib/rate-limit"
import type { NextRequest } from "next/server"

export const dynamic = "force-dynamic"

const bodySchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  content: z.string().min(1).max(500_000),
})

// POST /api/threat-models/:id/dfd/import — merge Terraform / Kubernetes / OpenAPI into the diagram.
// The merged diagram is saved unconfirmed so a person reviews it before analysis.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authCtx = await getAuthContext(req)
  if (!authCtx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (isReadOnly(authCtx.globalRole)) {
    return NextResponse.json({ error: "Access denied: read-only account" }, { status: 403 })
  }
  const rl = rateLimit(`dfd-import:${authCtx.id}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })

  const { id } = await params
  const tm = await prisma.threatModel.findUnique({ where: { id } })
  if (!tm || !(await canAccessProject(authCtx, tm.projectId))) {
    return NextResponse.json({ error: "Threat model not found" }, { status: 404 })
  }

  const body = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!body.success) return NextResponse.json({ error: "Send { kind, content }" }, { status: 400 })

  let incoming
  try {
    incoming = parseImport(body.data.kind, body.data.content)
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message.slice(0, 300) }, { status: 422 })
  }
  if (!incoming.nodes.length) {
    return NextResponse.json({ error: "Nothing recognisable was found in that file." }, { status: 422 })
  }

  const { dfd: base } = dfdFor(tm)
  const merged = mergeDfd(base, incoming)
  const valid = dfdSchema.safeParse(merged)
  if (!valid.success) {
    return NextResponse.json({ error: `The merged diagram is invalid: ${valid.error.issues[0].message}` }, { status: 422 })
  }

  await prisma.threatModel.update({
    where: { id },
    data: { dfd: merged as unknown as Prisma.InputJsonValue, dfdConfirmedAt: null },
  })

  return NextResponse.json({
    dfd: merged,
    draft: true,
    confirmedAt: null,
    engines: frameworksFrom(tm.engines),
    added: {
      nodes: merged.nodes.length - base.nodes.length,
      flows: merged.flows.length - base.flows.length,
    },
  })
}
