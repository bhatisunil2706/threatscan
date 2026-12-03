/* eslint-disable @typescript-eslint/no-explicit-any */
import { PrismaAdapter } from "@auth/prisma-adapter"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import CredentialsProvider from "next-auth/providers/credentials"
import { rateLimit } from "@/lib/rate-limit"

export const authOptions: any = {
  trustHost: true,
  adapter: PrismaAdapter(prisma) as any,
  session: { strategy: "jwt" as const },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const creds = credentials as Record<string, string> | undefined
        const email = creds?.email
        const password = creds?.password

        if (!email || !password) throw new Error("Invalid credentials")

        // 10 failed attempts per email per 15 minutes
        const rl = rateLimit(`login:${email.toLowerCase()}`, { limit: 10, windowMs: 15 * 60 * 1000 })
        if (!rl.allowed) {
          throw new Error("Too many login attempts. Please wait before trying again.")
        }

        const user = await prisma.user.findUnique({ where: { email } })
        if (!user || !user.password) throw new Error("Invalid credentials")

        const isCorrect = await bcrypt.compare(password, user.password)
        if (!isCorrect) throw new Error("Invalid credentials")

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          mustChangePassword: user.mustChangePassword,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }: { token: any; user: any }) {
      if (user) {
        token.id = user.id
        token.email = user.email
        token.name = user.name
        // Checked by src/proxy.ts; cleared by signing in again after a password change
        token.mustChangePassword = Boolean(user.mustChangePassword)
      }
      return token
    },
    async session({ session, token }: { session: any; token: any }) {
      if (token && session.user) {
        session.user.id = token.id as string
        session.user.email = token.email as string
        session.user.name = token.name as string
      }
      return session
    },
  },
}
