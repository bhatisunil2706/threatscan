"use client"
// Static demo only: answers the app's /api calls from recorded sample data, so the real interface runs with no
// server. Any change (POST, PUT, PATCH, DELETE) is refused with a friendly message: nothing is ever saved.
import { useState } from "react"

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? ""
const READ_ONLY = "This is a read-only demo with sample data, so changes aren't saved."

type Index = { exact: Record<string, string>; byPath: Record<string, string> }

function respond(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

if (typeof window !== "undefined" && !(window as unknown as { __demo?: boolean }).__demo) {
  ;(window as unknown as { __demo?: boolean }).__demo = true
  const realFetch = window.fetch.bind(window)
  let index: Promise<Index> | null = null
  const loadIndex = () => (index ??= realFetch(`${BASE}/demo-data/index.json`).then((r) => r.json()))
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
    const url = new URL(raw, window.location.href)
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, init)
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
    const path = url.pathname.slice(4).replace(/\/$/, "")
    if (method !== "GET") {
      // Signing out goes back to the start of the demo.
      if (path.startsWith("/auth/")) return respond(200, { url: `${window.location.origin}${BASE}/dashboard/` })
      return respond(403, { error: READ_ONLY, detail: READ_ONLY })
    }
    const idx = await loadIndex()
    // Exact recording first, then any recording of the same path (e.g. a different filter or page).
    const file = idx.exact[path + url.search] ?? idx.exact[path] ?? idx.byPath[path]
    if (!file) return respond(404, { error: "This part isn't available in the demo." })
    return realFetch(`${BASE}/demo-data/${file}`)
  }
}

export function DemoBanner() {
  const [open, setOpen] = useState(true)
  if (!open) return null
  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-slate-900 py-2 pl-4 pr-2 text-xs text-white shadow-lg">
      <span className="truncate">
        <strong>Live demo</strong> · sample data for a fictional company · changes aren&apos;t saved
      </span>
      <a
        href="https://github.com/bhatisunil2706/threatscan"
        className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 font-medium text-white hover:bg-white/20"
      >
        GitHub
      </a>
      <button
        className="shrink-0 rounded-full px-2 py-0.5 text-white/80 hover:bg-white/10 hover:text-white"
        onClick={() => setOpen(false)}
        aria-label="Hide demo notice"
      >
        Hide
      </button>
    </div>
  )
}
