"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FolderKanban, Plus, Shield, Clock, Trash2, User } from "lucide-react"

type Project = {
  id: string
  name: string
  description: string
  status: string
  businessCriticality?: string
  tags: string[]
  createdAt: string
  updatedAt: string
  creator?: { name: string; email: string }
  owner?: { id: string; name: string; email: string }
  _count: { threatModels: number; watchers: number }
  threatModels: {
    id: string
    analysisStatus: string
    threats: { riskLevel: string }[]
  }[]
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  IN_REVIEW: "bg-yellow-100 text-yellow-700",
  APPROVED: "bg-green-100 text-green-700",
  ARCHIVED: "bg-slate-200 text-slate-500",
}

const riskColors: Record<string, string> = {
  CRITICAL: "bg-red-100 text-red-700",
  HIGH: "bg-orange-100 text-orange-700",
  MEDIUM: "bg-yellow-100 text-yellow-700",
  LOW: "bg-green-100 text-green-700",
}

export default function ProjectsPage() {
  const router = useRouter()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects(d.projects || []))
      .finally(() => setLoading(false))
  }, [])

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete project "${name}"? This cannot be undone.`)) return
    setDeletingId(id)
    await fetch(`/api/projects/${id}`, { method: "DELETE" })
    setProjects((prev) => prev.filter((p) => p.id !== id))
    setDeletingId(null)
  }

  const getHighestRisk = (threats: { riskLevel: string }[]) => {
    const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
    for (const level of order) {
      if (threats.some((t) => t.riskLevel === level)) return level
    }
    return null
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Projects</h2>
          <p className="text-slate-500">Manage your threat modeling projects</p>
        </div>
        <Link href="/dashboard/projects/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        </Link>
      </div>

      {projects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <FolderKanban className="h-12 w-12 text-slate-300 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No projects yet</h3>
            <p className="text-slate-500 mb-4 max-w-md">
              Create your first threat modeling project. Our AI will perform a full STRIDE analysis.
            </p>
            <Link href="/dashboard/projects/new">
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Your First Project
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const latestModel = project.threatModels[0]
            const highestRisk = latestModel ? getHighestRisk(latestModel.threats) : null
            const threatCount = latestModel?.threats.length ?? 0

            return (
              <Card
                key={project.id}
                className="group cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => router.push(`/dashboard/projects/${project.id}`)}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base line-clamp-1">{project.name}</CardTitle>
                    <button
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:text-red-600"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDelete(project.id, project.name)
                      }}
                      disabled={deletingId === project.id}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <CardDescription className="line-clamp-2">{project.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[project.status] || statusColors.DRAFT}`}>
                      {project.status.replace("_", " ")}
                    </span>
                    {highestRisk && (
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${riskColors[highestRisk]}`}>
                        <Shield className="mr-1 h-3 w-3" />
                        {highestRisk} risk
                      </span>
                    )}
                    {project.tags?.map((tag) => (
                      <span key={tag} className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-purple-50 text-purple-700">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Shield className="h-3 w-3" />
                      {threatCount} threat{threatCount !== 1 ? "s" : ""}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  {project.owner && (
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <User className="h-3 w-3" />
                      <span>Owner: {project.owner.name || project.owner.email}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
