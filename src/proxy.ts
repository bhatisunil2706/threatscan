import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"

// Next.js 16 proxy (previously called middleware) — must export a function named 'proxy'.
// Protects all dashboard and key API routes at the edge before any route handler runs.
export async function proxy(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  })

  const isAuthRoute =
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/register")

  if (!token && !isAuthRoute) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("callbackUrl", request.nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/api/projects/:path*",
    "/api/threat-models/:path*",
    "/api/checker/:path*",
    "/api/integrations/:path*",
    "/api/stats/:path*",
    "/api/admin/:path*",
    "/api/me",
    "/api/prd/:path*",
  ],
}
