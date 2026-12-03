import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { rateLimit, getClientIp } from "@/lib/rate-limit"

export const dynamic = 'force-dynamic'

const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
})

export async function POST(request: Request) {
  // 10 registration attempts per IP per hour
  const ip = getClientIp(request)
  const rl = rateLimit(`register:${ip}`, { limit: 10, windowMs: 60 * 60 * 1000 })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  try {
    const body = await request.json()
    const parsed = registerSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      )
    }

    const { name, email, password } = parsed.data
    const hashedPassword = await bcrypt.hash(password, 12)
    const selfRegistrationOpen = process.env.ALLOW_SELF_REGISTRATION === "true"

    // The first account becomes the Admin (bootstraps a fresh install). After that,
    // sign-up is closed unless ALLOW_SELF_REGISTRATION=true; admins add users instead.
    // Serializable so two concurrent first sign-ups can't both become Admin.
    const result = await prisma.$transaction(
      async (tx) => {
        const adminCount = await tx.user.count({ where: { globalRole: "ADMIN" } })
        const isBootstrap = adminCount === 0
        if (!isBootstrap && !selfRegistrationOpen) return { closed: true as const }

        const existingUser = await tx.user.findUnique({ where: { email } })
        if (existingUser) return { exists: true as const }

        const user = await tx.user.create({
          data: {
            name,
            email,
            password: hashedPassword,
            ...(isBootstrap ? { globalRole: "ADMIN" as const, scope: "ENTIRE_ORG" as const } : {}),
          },
          select: { id: true, name: true, email: true, globalRole: true, createdAt: true },
        })
        return { user }
      },
      { isolationLevel: "Serializable" }
    )

    if ("closed" in result) {
      return NextResponse.json(
        { error: "Registration is closed. Ask an administrator to create your account." },
        { status: 403 }
      )
    }
    if ("exists" in result) {
      return NextResponse.json(
        { error: "User with this email already exists" },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { user: result.user, message: "User created successfully" },
      { status: 201 }
    )
  } catch (error) {
    console.error("Registration error:", error)
    return NextResponse.json(
      { error: "An error occurred during registration" },
      { status: 500 }
    )
  }
}
