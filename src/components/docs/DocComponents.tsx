import React from "react"

// ── Section with anchor ──────────────────────────────────────────────────────

export function DocSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-24 mb-10">
      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 pb-2 border-b border-slate-200 dark:border-slate-700">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function DocSubSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <div id={id} className="scroll-mt-24 mb-6">
      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200 mb-3">
        {title}
      </h3>
      {children}
    </div>
  )
}

// ── Numbered step ────────────────────────────────────────────────────────────

export function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="space-y-4 my-4">{children}</ol>
}

export function Step({
  number,
  title,
  children,
}: {
  number: number
  title: string
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-4">
      <span className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center mt-0.5">
        {number}
      </span>
      <div className="flex-1">
        <p className="font-medium text-slate-900 dark:text-slate-100 mb-1">{title}</p>
        <div className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">{children}</div>
      </div>
    </li>
  )
}

// ── Callouts ─────────────────────────────────────────────────────────────────

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 my-4 text-sm text-blue-800 dark:text-blue-200">
      <span className="flex-shrink-0 font-bold">ℹ</span>
      <div className="leading-relaxed">{children}</div>
    </div>
  )
}

export function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 my-4 text-sm text-amber-800 dark:text-amber-200">
      <span className="flex-shrink-0 font-bold">⚠</span>
      <div className="leading-relaxed">{children}</div>
    </div>
  )
}

export function Tip({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4 my-4 text-sm text-green-800 dark:text-green-200">
      <span className="flex-shrink-0 font-bold">✓</span>
      <div className="leading-relaxed">{children}</div>
    </div>
  )
}

// ── Inline code / field name ─────────────────────────────────────────────────

export function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-mono px-1.5 py-0.5 rounded">
      {children}
    </code>
  )
}

export function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="bg-slate-900 text-slate-100 text-xs font-mono p-4 rounded-lg overflow-x-auto my-4 leading-relaxed">
      {children}
    </pre>
  )
}

// ── Field documentation ──────────────────────────────────────────────────────

export function FieldList({ children }: { children: React.ReactNode }) {
  return <dl className="space-y-3 my-4">{children}</dl>
}

export function Field({
  name,
  required,
  children,
}: {
  name: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex gap-3">
      <dt className="flex-shrink-0 flex items-start gap-1.5 pt-0.5">
        <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded whitespace-nowrap">
          {name}
        </span>
        {required && (
          <span className="text-xs text-red-500 font-medium whitespace-nowrap">required</span>
        )}
      </dt>
      <dd className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{children}</dd>
    </div>
  )
}

// ── Generic prose paragraph ──────────────────────────────────────────────────

export function P({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-3">{children}</p>
  )
}

// ── Simple key-value definition list ─────────────────────────────────────────

export function DefList({ items }: { items: { term: string; def: string }[] }) {
  return (
    <dl className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden my-4">
      {items.map(({ term, def }) => (
        <div key={term} className="flex gap-4 px-4 py-3 bg-white dark:bg-slate-900">
          <dt className="w-40 flex-shrink-0 text-sm font-medium text-slate-800 dark:text-slate-200">
            {term}
          </dt>
          <dd className="text-sm text-slate-600 dark:text-slate-400">{def}</dd>
        </div>
      ))}
    </dl>
  )
}

// ── Table ────────────────────────────────────────────────────────────────────

export function DocTable({
  headers,
  rows,
}: {
  headers: string[]
  rows: (string | React.ReactNode)[][]
}) {
  return (
    <div className="overflow-x-auto my-4 rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 dark:bg-slate-800">
          <tr>
            {headers.map((h) => (
              <th
                key={h}
                className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wide"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3 text-slate-700 dark:text-slate-300">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── Badge ────────────────────────────────────────────────────────────────────

export function Badge({
  children,
  color = "blue",
}: {
  children: React.ReactNode
  color?: "blue" | "green" | "purple" | "amber" | "slate" | "red" | "indigo"
}) {
  const colors: Record<string, string> = {
    blue:   "bg-blue-100 text-blue-700 border-blue-200",
    green:  "bg-green-100 text-green-700 border-green-200",
    purple: "bg-purple-100 text-purple-700 border-purple-200",
    amber:  "bg-amber-100 text-amber-700 border-amber-200",
    slate:  "bg-slate-100 text-slate-600 border-slate-200",
    red:    "bg-red-100 text-red-700 border-red-200",
    indigo: "bg-indigo-100 text-indigo-700 border-indigo-200",
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${colors[color]}`}>
      {children}
    </span>
  )
}

// ── Page title block ─────────────────────────────────────────────────────────

export function PageHeader({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="mb-10 pb-6 border-b border-slate-200 dark:border-slate-700">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-3">{title}</h1>
      <p className="text-base text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
        {description}
      </p>
    </div>
  )
}

// ── "On this page" anchor link ────────────────────────────────────────────────

export function OnThisPage({ links }: { links: { id: string; label: string; sub?: boolean }[] }) {
  return (
    <nav className="hidden xl:block sticky top-24 w-52 flex-shrink-0 pl-4">
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
        On this page
      </p>
      <ul className="space-y-1.5">
        {links.map(({ id, label, sub }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={`block text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors leading-snug ${sub ? "pl-3" : ""}`}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
