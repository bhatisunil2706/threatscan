import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"

const CHANGE_PASSWORD_PAGE = "/change-password"
const CHANGE_PASSWORD_API = "/api/me/password"

// Next.js 16 proxy (previously called middleware) — must export a function named 'proxy'.
// Protects all dashboard and key API routes at the edge before any route handler runs.
export async function proxy(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  })

  const { pathname } = request.nextUrl

  const isAuthRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/register")

  if (!token && !isAuthRoute) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("callbackUrl", pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Accounts created by an admin get a temporary password and must change it
  // before using anything else.
  if (token?.mustChangePassword) {
    const allowed =
      pathname === CHANGE_PASSWORD_PAGE ||
      pathname === CHANGE_PASSWORD_API ||
      pathname === "/api/me"
    if (!allowed) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "You must change your password before continuing." },
          { status: 403 }
        )
      }
      return NextResponse.redirect(new URL(CHANGE_PASSWORD_PAGE, request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/change-password",
    "/api/projects/:path*",
    "/api/threat-models/:path*",
    "/api/checker/:path*",
    "/api/integrations/:path*",
    "/api/stats/:path*",
    "/api/admin/:path*",
    "/api/me/:path*",
    "/api/prd/:path*",
    "/api/diagrams/:path*",
    "/api/diagram-tag-options",
    "/api/issues",
    "/api/ai-providers",
  ],
}
