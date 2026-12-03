"use client"

import { useSession, signOut } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Shield, LayoutDashboard, FolderKanban, Settings, LogOut, Sun, Moon, UserCog, Plug, ShieldCheck, BookOpen, ShieldAlert, GitBranch } from "lucide-react"
import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { data: session, status } = useSession()
  const router = useRouter()
  const pathname = usePathname()
  const [isDark, setIsDark] = useState(false)
  const [userRole, setUserRole] = useState<string | null>(null)

  // Helper: active nav link class
  const navClass = (href: string, exact = false) => {
    const isActive = exact ? pathname === href : pathname.startsWith(href)
    return `flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
      isActive
        ? "bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-fg)] font-medium shadow-sm"
        : "text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] hover:text-white"
    }`
  }

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login")
    }
  }, [status, router])

  // Dark mode: read from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem("theme")
    if (stored === "dark") {
      document.documentElement.classList.add("dark")
      setIsDark(true)
    } else if (stored === "light") {
      document.documentElement.classList.remove("dark")
      setIsDark(false)
    }
  }, [])

  // Fetch current user role for admin badge
  useEffect(() => {
    if (status === "authenticated") {
      fetch("/api/me")
        .then((r) => r.json())
        .then((d) => setUserRole(d.globalRole ?? null))
        .catch(() => {})
    }
  }, [status])

  const toggleDark = () => {
    if (isDark) {
      document.documentElement.classList.remove("dark")
      localStorage.setItem("theme", "light")
      setIsDark(false)
    } else {
      document.documentElement.classList.add("dark")
      localStorage.setItem("theme", "dark")
      setIsDark(true)
    }
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900 mx-auto"></div>
          <p className="mt-4 text-sm text-[var(--text-secondary)]">Loading...</p>
        </div>
      </div>
    )
  }

  if (status === "unauthenticated") {
    return null
  }

  const userInitials = session?.user?.name
    ? session.user.name.split(" ").map(n => n[0]).join("").toUpperCase()
    : session?.user?.email?.[0].toUpperCase() || "U"

  return (
    <div className="flex min-h-screen bg-[var(--bg-base)]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)]">
        <div className="flex h-16 items-center border-b border-[var(--sidebar-border)] px-6 text-white">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-xl">
            <Shield className="h-6 w-6 text-[#8da4ef]" />
            <span>ThreatScan</span>
          </Link>
        </div>
        <nav className="space-y-1 p-4">
          <Link href="/dashboard" className={navClass("/dashboard", true)}>
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </Link>
          <Link href="/dashboard/projects" className={navClass("/dashboard/projects")}>
            <FolderKanban className="h-5 w-5" />
            <span>Projects</span>
          </Link>
          <Link href="/dashboard/issues" className={navClass("/dashboard/issues")}>
            <ShieldAlert className="h-5 w-5" />
            <span>Issues</span>
          </Link>
          {["ADMIN", "POLICY_MANAGER", "SECURITY_CHAMPION"].includes(userRole ?? "") && (
            <Link href="/dashboard/diagrams" className={navClass("/dashboard/diagrams")}>
              <GitBranch className="h-5 w-5" />
              <span>Diagrams</span>
            </Link>
          )}
          {userRole === "ADMIN" && (
            <Link href="/dashboard/users" className={navClass("/dashboard/users")}>
              <UserCog className="h-5 w-5" />
              <span>Users</span>
            </Link>
          )}
          <Link href="/dashboard/checker" className={navClass("/dashboard/checker")}>
            <ShieldCheck className="h-5 w-5" />
            <span>TM Checker</span>
          </Link>
          {userRole === "ADMIN" && (
            <Link href="/dashboard/integrations" className={navClass("/dashboard/integrations")}>
              <Plug className="h-5 w-5" />
              <span>Integrations</span>
            </Link>
          )}
          <Link href="/dashboard/settings" className={navClass("/dashboard/settings")}>
            <Settings className="h-5 w-5" />
            <span>Settings</span>
          </Link>
          <Link href="/docs" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)] hover:text-white transition-colors">
            <BookOpen className="h-5 w-5" />
            <span>Docs</span>
          </Link>
        </nav>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <header className="flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--bg-surface)] px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">
              Welcome back, {session?.user?.name || "User"}
            </h1>
            {userRole === "ADMIN" && (
              <span className="inline-flex items-center rounded-full bg-blue-100 dark:bg-blue-900/40 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                Admin
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* Dark mode toggle */}
            <Button variant="ghost" size="sm" onClick={toggleDark} aria-label="Toggle theme">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-10 w-10 rounded-full">
                  <Avatar>
                    <AvatarFallback>{userInitials}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium">{session?.user?.name}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{session?.user?.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/login" })}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  )
}
