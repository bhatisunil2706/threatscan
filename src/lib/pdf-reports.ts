/**
 * pdf-reports.ts
 * Client-side PDF generation helpers for ThreatScan.
 *
 * Three report types:
 *  1. exportDetailedPdf   — full threat table (existing, refactored here)
 *  2. exportExecutivePdf  — executive summary for management
 *  3. exportTrendsPdf     — trend analysis report using weekly data
 */

// ─── Shared types ─────────────────────────────────────────────────────────────

export type PdfThreat = {
  title: string
  description: string
  strideCategory: string
  affectedComponent: string
  riskLevel: string
  likelihood: string
  impact: string
  mitigation: string
  mitigationStatus: string
  assignee?: { name: string | null; email: string } | null
}

export type PdfThreatModel = {
  name?: string
  version: number
  analysisStatus: string
  aiProvider?: string
  strideAnalysis?: { summary: string }
  techStack?: string[]
  dataClassification?: string[]
  complianceReqs?: string[]
  deploymentModel?: Record<string, string>
  threats: PdfThreat[]
  createdAt: string
}

export type PdfProject = {
  id: string
  name: string
  description: string
  status: string
  businessCriticality?: string
  tags?: string[]
  threatModels: PdfThreatModel[]
}

export type TrendWeek = {
  week: string
  CRITICAL: number
  HIGH: number
  MEDIUM: number
  LOW: number
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Builds a safe filename: {threatModelName}_{YYYY-MM-DD}_{HH-MM}_{suffix}.pdf */
function buildPdfFilename(project: PdfProject, suffix: string): string {
  const tmName = project.threatModels[0]?.name ?? project.name
  const now = new Date()
  const date = now.toISOString().slice(0, 10)                        // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 5).replace(":", "-")      // HH-MM
  const safe = (s: string) => s.replace(/[^a-z0-9_\-]/gi, "_").replace(/_+/g, "_")
  return `${safe(tmName)}_${date}_${time}_${suffix}.pdf`
}

async function loadLogoBase64(): Promise<string | null> {
  try {
    const res = await fetch("/junglee-logo.jpg")
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function cvssScore(likelihood: string, impact: string, riskLevel: string): number {
  const l = likelihood?.toLowerCase() ?? ""
  const i = impact?.toLowerCase() ?? ""
  const lScore = l.includes("high") ? 3 : l.includes("medium") ? 2 : 1
  const iScore = i.includes("high") ? 3 : i.includes("medium") ? 2 : 1
  const base = lScore * iScore
  if (riskLevel === "CRITICAL") return Math.min(10, base + 4)
  if (riskLevel === "HIGH") return Math.min(8.9, base + 3)
  if (riskLevel === "MEDIUM") return Math.min(6.9, base + 1)
  return Math.min(3.9, base)
}

/** Draw branded header — logo left, company right, gradient bar under */
async function drawHeader(doc: import("jspdf").jsPDF, logo: string | null, pageWidth: number, title: string, subtitle: string) {
  // Gradient-style header bar
  doc.setFillColor(15, 23, 42) // slate-900
  doc.rect(0, 0, pageWidth, 22, "F")

  // Logo
  if (logo) {
    try {
      doc.addImage(logo, "JPEG", 8, 2, 28, 18)
    } catch { /* skip if fails */ }
  }

  // Title
  doc.setFontSize(14)
  doc.setTextColor(255, 255, 255)
  doc.setFont("helvetica", "bold")
  doc.text(String(title || " "), logo ? 42 : 8, 10)

  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(148, 163, 184) // slate-400
  doc.text(String(subtitle || " "), logo ? 42 : 8, 17)

  // Accent bar
  doc.setFillColor(37, 99, 235) // blue-600
  doc.rect(0, 22, pageWidth, 1.5, "F")
}

/** Draw page footer with page number */
function drawFooter(doc: import("jspdf").jsPDF, pageNum: number, totalPages: number, pageWidth: number) {
  const y = doc.internal.pageSize.getHeight() - 8
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.3)
  doc.line(14, y - 2, pageWidth - 14, y - 2)
  doc.setFontSize(7)
  doc.setTextColor(148, 163, 184)
  doc.setFont("helvetica", "normal")
  doc.text("ThreatScan by Junglee Games — Confidential", 14, y + 1)
  doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 14, y + 1, { align: "right" })
}

/** Coloured risk badge drawn in a cell */
function riskCellColor(riskLevel: string): [number, number, number] {
  const map: Record<string, [number, number, number]> = {
    CRITICAL: [254, 202, 202],
    HIGH: [254, 215, 170],
    MEDIUM: [253, 246, 178],
    LOW: [187, 247, 208],
  }
  return map[riskLevel] ?? [241, 245, 249]
}

/** Draw a small stat box */
function drawStatBox(
  doc: import("jspdf").jsPDF,
  x: number, y: number, w: number, h: number,
  label: string, value: string,
  bg: [number, number, number], fg: [number, number, number]
) {
  doc.setFillColor(...bg)
  doc.roundedRect(x, y, w, h, 2, 2, "F")
  doc.setFontSize(16)
  doc.setTextColor(...fg)
  doc.setFont("helvetica", "bold")
  doc.text(value, x + w / 2, y + h * 0.55, { align: "center" })
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.setFont("helvetica", "normal")
  doc.text(label, x + w / 2, y + h * 0.85, { align: "center" })
}

// ─── 1. Detailed threat table report ─────────────────────────────────────────

export async function exportDetailedPdf(project: PdfProject) {
  const { default: jsPDF } = await import("jspdf")
  const { default: autoTable } = await import("jspdf-autotable")

  const logo = await loadLogoBase64()
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()

  const latestModel = project.threatModels[0]
  const threats = latestModel?.threats ?? []

  await drawHeader(
    doc, logo, pageWidth,
    `Threat Model Report — ${project.name}`,
    `Generated: ${new Date().toLocaleString()}`
  )

  let curY = 30

  // Summary
  if (latestModel?.strideAnalysis?.summary) {
    doc.setFontSize(9)
    doc.setTextColor(30, 41, 59)
    doc.setFont("helvetica", "bold")
    doc.text("Executive Summary", 14, curY)
    curY += 5
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(71, 85, 105)
    const lines = doc.splitTextToSize(latestModel.strideAnalysis.summary, pageWidth - 28)
    const safeTextLines = (lines as string[]).length > 0 ? lines as string[] : [" "]
    doc.text(safeTextLines, 14, curY)
    curY += safeTextLines.length * 4 + 4
  }

  // Stats
  const critical = threats.filter((t) => t.riskLevel === "CRITICAL").length
  const high = threats.filter((t) => t.riskLevel === "HIGH").length
  const medium = threats.filter((t) => t.riskLevel === "MEDIUM").length
  const low = threats.filter((t) => t.riskLevel === "LOW").length
  const open = threats.filter((t) => t.mitigationStatus === "OPEN").length
  const resolved = threats.filter((t) => t.mitigationStatus === "RESOLVED").length

  const boxW = 28, boxH = 16, gap = 4
  const startX = 14
  drawStatBox(doc, startX, curY, boxW, boxH, "Total", String(threats.length), [241, 245, 249], [15, 23, 42])
  drawStatBox(doc, startX + (boxW + gap), curY, boxW, boxH, "Critical", String(critical), [254, 226, 226], [185, 28, 28])
  drawStatBox(doc, startX + 2 * (boxW + gap), curY, boxW, boxH, "High", String(high), [255, 237, 213], [154, 52, 18])
  drawStatBox(doc, startX + 3 * (boxW + gap), curY, boxW, boxH, "Medium", String(medium), [254, 252, 232], [113, 63, 18])
  drawStatBox(doc, startX + 4 * (boxW + gap), curY, boxW, boxH, "Low", String(low), [220, 252, 231], [20, 83, 45])
  drawStatBox(doc, startX + 5 * (boxW + gap), curY, boxW, boxH, "Open", String(open), [239, 246, 255], [29, 78, 216])
  drawStatBox(doc, startX + 6 * (boxW + gap), curY, boxW, boxH, "Resolved", String(resolved), [240, 253, 244], [21, 128, 61])
  curY += boxH + 5

  // Table
  autoTable(doc, {
    startY: curY,
    head: [["#", "Title", "STRIDE", "Component", "Risk", "CVSS", "Likelihood", "Impact", "Status", "Mitigation"]],
    body: threats.map((t, i) => [
      String(i + 1),
      safeStr(t.title),
      safeStr(t.strideCategory).replace(/_/g, " "),
      safeStr(t.affectedComponent),
      safeStr(t.riskLevel),
      String(cvssScore(t.likelihood, t.impact, t.riskLevel)),
      safeStr(t.likelihood),
      safeStr(t.impact),
      safeStr(t.mitigationStatus).replace(/_/g, " "),
      safeStr(t.mitigation),
    ]),
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 38 },
      2: { cellWidth: 26 },
      3: { cellWidth: 28 },
      4: { cellWidth: 16 },
      5: { cellWidth: 12 },
      6: { cellWidth: 16 },
      7: { cellWidth: 12 },
      8: { cellWidth: 20 },
      9: { cellWidth: 55 },
    },
    didDrawCell: (data) => {
      if (data.section === "body" && data.column.index === 4) {
        const val = data.cell.text[0] || " "
        const col = riskCellColor(val)
        doc.setFillColor(...col)
        doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F")
        doc.setTextColor(30, 41, 59)
        doc.setFontSize(7)
        doc.setFont("helvetica", "bold")
        doc.text(val, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2 + 1, { align: "center" })
      }
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      drawFooter(doc, data.pageNumber, (doc as unknown as { internal: { pages: unknown[] } }).internal.pages.length - 1, pageWidth)
    },
  })

  doc.save(buildPdfFilename(project, "detailed_threat_report"))
}

// ─── 2. Executive summary report ──────────────────────────────────────────────

/** Safely convert a Prisma Json array field to string[] */
function toStringArray(val: unknown): string[] {
  if (!val) return []
  if (Array.isArray(val)) return val.map(String).filter(Boolean)
  if (typeof val === "string") {
    try { return JSON.parse(val) } catch { return [] }
  }
  return []
}

/** Safely wrap text — always returns at least one non-empty line */
function safeLines(doc: import("jspdf").jsPDF, text: unknown, maxWidth: number): string[] {
  const str = String(text ?? "").replace(/\n/g, " ").trim()
  if (!str) return [" "]
  const lines = doc.splitTextToSize(str, maxWidth)
  return (lines as string[]).length > 0 ? lines as string[] : [" "]
}

/** Safe single-line text — never empty */
function safeStr(val: unknown): string {
  const s = String(val ?? "").replace(/\n/g, " ").trim()
  return s || " "
}

export async function exportExecutivePdf(project: PdfProject) {
  const { default: jsPDF } = await import("jspdf")
  const { default: autoTable } = await import("jspdf-autotable")

  const logo = await loadLogoBase64()
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pw = doc.internal.pageSize.getWidth()   // page width shorthand
  const contentW = pw - 28                       // usable content width

  const latestModel = project.threatModels[0]
  const threats = latestModel?.threats ?? []

  // Normalise Json fields that Prisma returns as unknown
  const techStack     = toStringArray(latestModel?.techStack)
  const complianceReqs = toStringArray(latestModel?.complianceReqs)
  const dataClassification = toStringArray(latestModel?.dataClassification)

  const critical   = threats.filter((t) => t.riskLevel === "CRITICAL").length
  const high       = threats.filter((t) => t.riskLevel === "HIGH").length
  const medium     = threats.filter((t) => t.riskLevel === "MEDIUM").length
  const low        = threats.filter((t) => t.riskLevel === "LOW").length
  const open       = threats.filter((t) => t.mitigationStatus === "OPEN").length
  const inProgress = threats.filter((t) => t.mitigationStatus === "IN_PROGRESS").length
  const resolved   = threats.filter((t) => t.mitigationStatus === "RESOLVED").length
  const accepted   = threats.filter((t) => t.mitigationStatus === "ACCEPTED").length

  // ── PAGE 1: Cover ──────────────────────────────────────────────────────────
  await drawHeader(doc, logo, pw,
    "Executive Security Report",
    safeStr(`${project.name}  |  ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`)
  )

  let y = 34

  // Project info block
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(14, y, contentW, 36, 3, 3, "F")

  doc.setFontSize(12)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(15, 23, 42)
  doc.text(safeStr(project.name), 20, y + 9)

  // Description — split to avoid newline crash
  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(71, 85, 105)
  const descLines = safeLines(doc, project.description, contentW - 12)
  // Show max 2 lines of description to keep layout stable
  doc.text(descLines.slice(0, 2), 20, y + 16)

  // Meta row
  const deployStr = latestModel?.deploymentModel
    ? Object.values(latestModel.deploymentModel).filter(Boolean).join(" / ")
    : ""
  const metaParts = [
    project.businessCriticality ? `Criticality: ${safeStr(project.businessCriticality)}` : "",
    complianceReqs.length ? `Compliance: ${complianceReqs.join(", ")}` : "",
    deployStr ? `Deploy: ${deployStr}` : "",
  ].filter(Boolean)

  const metaStr = metaParts.join("  ·  ")
  if (metaStr.trim()) {
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    const metaLines = safeLines(doc, metaStr, contentW - 12)
    doc.text(metaLines.slice(0, 2), 20, y + 29)
  }
  y += 44

  // Risk posture banner
  const riskScore = critical > 0 ? "CRITICAL RISK" : high > 3 ? "HIGH RISK" : high > 0 ? "ELEVATED RISK" : medium > 0 ? "MODERATE RISK" : "LOW RISK"
  const riskBg: [number, number, number] = critical > 0 ? [254, 226, 226] : high > 3 ? [255, 237, 213] : high > 0 ? [255, 247, 237] : [220, 252, 231]
  const riskFg: [number, number, number] = critical > 0 ? [185, 28, 28] : high > 3 ? [154, 52, 18] : high > 0 ? [180, 83, 9] : [21, 128, 61]
  doc.setFillColor(...riskBg)
  doc.roundedRect(14, y, contentW, 12, 3, 3, "F")
  doc.setFontSize(10)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(...riskFg)
  doc.text(`Overall Risk Posture: ${riskScore}`, pw / 2, y + 8, { align: "center" })
  y += 18

  // Stat boxes — 2 rows of 4
  const bw = (contentW - 12) / 4
  const bh = 18
  drawStatBox(doc, 14,                y, bw, bh, "Total Threats",  String(threats.length), [241, 245, 249], [15, 23, 42])
  drawStatBox(doc, 14 + bw + 4,       y, bw, bh, "Critical",       String(critical),       [254, 226, 226], [185, 28, 28])
  drawStatBox(doc, 14 + 2*(bw+4),     y, bw, bh, "High",           String(high),           [255, 237, 213], [154, 52, 18])
  drawStatBox(doc, 14 + 3*(bw+4),     y, bw, bh, "Med / Low",      `${medium} / ${low}`,   [254, 252, 232], [113, 63, 18])
  y += bh + 3
  drawStatBox(doc, 14,                y, bw, bh, "Open",           String(open),           [239, 246, 255], [29, 78, 216])
  drawStatBox(doc, 14 + bw + 4,       y, bw, bh, "In Progress",    String(inProgress),     [245, 243, 255], [109, 40, 217])
  drawStatBox(doc, 14 + 2*(bw+4),     y, bw, bh, "Resolved",       String(resolved),       [240, 253, 244], [21, 128, 61])
  drawStatBox(doc, 14 + 3*(bw+4),     y, bw, bh, "Accepted",       String(accepted),       [249, 250, 251], [75, 85, 99])
  y += bh + 8

  // AI Summary
  const summary = latestModel?.strideAnalysis?.summary
  if (summary && summary.trim()) {
    doc.setFillColor(239, 246, 255)
    doc.roundedRect(14, y, contentW, 7, 2, 2, "F")
    doc.setFontSize(9)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(29, 78, 216)
    doc.text("Security Assessment", 18, y + 5)
    y += 11

    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(30, 41, 59)
    const summaryLines = safeLines(doc, summary, contentW)
    doc.text(summaryLines, 14, y)
    y += summaryLines.length * 4 + 6
  }

  // STRIDE breakdown table
  const strideCategories = ["SPOOFING","TAMPERING","REPUDIATION","INFORMATION_DISCLOSURE","DENIAL_OF_SERVICE","ELEVATION_OF_PRIVILEGE"]
  const strideCounts = strideCategories.map((cat) => ({
    cat: cat.replace(/_/g, " "),
    count: threats.filter((t) => t.strideCategory === cat).length,
    crit:  threats.filter((t) => t.strideCategory === cat && t.riskLevel === "CRITICAL").length,
  })).filter((s) => s.count > 0)

  if (strideCounts.length > 0) {
    doc.setFontSize(9)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(15, 23, 42)
    doc.text("STRIDE Category Breakdown", 14, y)
    y += 4

    autoTable(doc, {
      startY: y,
      head: [["STRIDE Category", "Threats", "Critical", "% of Total"]],
      body: strideCounts.map((s) => [
        s.cat,
        String(s.count),
        String(s.crit),
        `${Math.round((s.count / Math.max(threats.length, 1)) * 100)}%`,
      ]),
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 65 },
        1: { cellWidth: 25, halign: "center" },
        2: { cellWidth: 22, halign: "center" },
        3: { cellWidth: 25, halign: "center" },
      },
      margin: { left: 14, right: 14 },
      didDrawPage: (data) => { drawFooter(doc, data.pageNumber, 999, pw) },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  }

  // ── PAGE 2: Critical & High threats ────────────────────────────────────────
  const highPriorityThreats = threats.filter((t) => t.riskLevel === "CRITICAL" || t.riskLevel === "HIGH")
  if (highPriorityThreats.length > 0) {
    doc.addPage()
    await drawHeader(doc, logo, pw, "Critical & High Risk Threats", safeStr(`${project.name}  |  Action Required`))

    autoTable(doc, {
      startY: 30,
      head: [["#", "Threat", "STRIDE", "Component", "Risk", "Status", "Mitigation"]],
      body: highPriorityThreats.map((t, i) => [
        String(i + 1),
        safeStr(t.title),
        safeStr(t.strideCategory).replace(/_/g, " "),
        safeStr(t.affectedComponent),
        safeStr(t.riskLevel),
        safeStr(t.mitigationStatus).replace(/_/g, " "),
        safeStr(t.mitigation),
      ]),
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: 40 },
        2: { cellWidth: 28 },
        3: { cellWidth: 26 },
        4: { cellWidth: 18 },
        5: { cellWidth: 24 },
        6: { cellWidth: 42 },
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 4) {
          const val = data.cell.text[0] || " "
          const col = riskCellColor(val)
          doc.setFillColor(...col)
          doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F")
          doc.setTextColor(30, 41, 59)
          doc.setFontSize(8)
          doc.setFont("helvetica", "bold")
          doc.text(val, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2 + 1, { align: "center" })
        }
      },
      margin: { left: 14, right: 14 },
      didDrawPage: (data) => { drawFooter(doc, data.pageNumber, 999, pw) },
    })
  }

  // ── PAGE 3: Recommendations ────────────────────────────────────────────────
  doc.addPage()
  await drawHeader(doc, logo, pw, "Security Recommendations", safeStr(`${project.name}  |  Remediation Roadmap`))

  let ry = 32
  const openThreats = threats
    .filter((t) => t.mitigationStatus === "OPEN" || t.mitigationStatus === "IN_PROGRESS")
    .sort((a, b) => {
      const order: Record<string,number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }
      return (order[a.riskLevel] ?? 9) - (order[b.riskLevel] ?? 9)
    })
    .slice(0, 10)

  if (openThreats.length > 0) {
    doc.setFontSize(10)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(15, 23, 42)
    doc.text("Top Priority Items Requiring Attention", 14, ry)
    ry += 5

    autoTable(doc, {
      startY: ry,
      head: [["#", "Threat", "Risk", "Component", "Recommended Action"]],
      body: openThreats.map((t, i) => [
        String(i + 1),
        safeStr(t.title),
        safeStr(t.riskLevel),
        safeStr(t.affectedComponent),
        safeStr(t.mitigation),
      ]),
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 40 },
        2: { cellWidth: 18 },
        3: { cellWidth: 32 },
        4: { cellWidth: 82 },
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 2) {
          const val = data.cell.text[0] || " "
          const col = riskCellColor(val)
          doc.setFillColor(...col)
          doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F")
          doc.setTextColor(30, 41, 59)
          doc.setFontSize(8)
          doc.setFont("helvetica", "bold")
          doc.text(val, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2 + 1, { align: "center" })
        }
      },
      margin: { left: 14, right: 14 },
      didDrawPage: (data) => { drawFooter(doc, data.pageNumber, 999, pw) },
    })
    ry = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  }

  // System context box
  const contextLines: string[] = []
  if (techStack.length)          contextLines.push(`Tech Stack: ${techStack.join(", ")}`)
  if (complianceReqs.length)     contextLines.push(`Compliance: ${complianceReqs.join(", ")}`)
  if (dataClassification.length) contextLines.push(`Data: ${dataClassification.join(", ")}`)

  if (contextLines.length > 0) {
    const boxH = 8 + contextLines.length * 6
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(14, ry, contentW, boxH, 3, 3, "F")
    doc.setFontSize(8)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(15, 23, 42)
    doc.text("System Context", 18, ry + 6)
    doc.setFont("helvetica", "normal")
    doc.setTextColor(71, 85, 105)
    contextLines.forEach((line, i) => {
      doc.text(safeStr(line), 18, ry + 12 + i * 6)
    })
  }

  // Retroactively fix page numbers
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    drawFooter(doc, p, totalPages, pw)
  }

  doc.save(buildPdfFilename(project, "executive_report"))
}

// ─── 3. Trends / management report ───────────────────────────────────────────

export async function exportTrendsPdf(project: PdfProject, trendData: TrendWeek[]) {
  const { default: jsPDF } = await import("jspdf")
  const { default: autoTable } = await import("jspdf-autotable")

  const logo = await loadLogoBase64()
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()

  const allModels = project.threatModels
  const latestModel = allModels[0]
  const threats = latestModel?.threats ?? []

  // ── PAGE 1: Trend Overview ──
  await drawHeader(doc, logo, pageWidth,
    "Security Trend Report",
    safeStr(`${project.name}  |  ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`)
  )

  let y = 32

  // Intro
  doc.setFontSize(8.5)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(71, 85, 105)
  doc.text(
    `This report presents threat model trends across ${allModels.length} analysis run${allModels.length !== 1 ? "s" : ""} for ${project.name}. ` +
    `It is intended for senior management and security leadership.`,
    14, y, { maxWidth: pageWidth - 28 }
  )
  y += 12

  // Current snapshot stats
  const critical = threats.filter((t) => t.riskLevel === "CRITICAL").length
  const high = threats.filter((t) => t.riskLevel === "HIGH").length
  const medium = threats.filter((t) => t.riskLevel === "MEDIUM").length
  const low = threats.filter((t) => t.riskLevel === "LOW").length
  const resolved = threats.filter((t) => t.mitigationStatus === "RESOLVED").length
  const resolutionRate = threats.length > 0 ? Math.round((resolved / threats.length) * 100) : 0

  const bw = (pageWidth - 28 - 12) / 4
  const bh = 20
  drawStatBox(doc, 14, y, bw, bh, "Total (Latest)", String(threats.length), [241, 245, 249], [15, 23, 42])
  drawStatBox(doc, 14 + bw + 4, y, bw, bh, "Critical", String(critical), [254, 226, 226], [185, 28, 28])
  drawStatBox(doc, 14 + 2 * (bw + 4), y, bw, bh, "High", String(high), [255, 237, 213], [154, 52, 18])
  drawStatBox(doc, 14 + 3 * (bw + 4), y, bw, bh, "Resolution Rate", `${resolutionRate}%`, [240, 253, 244], [21, 128, 61])
  y += bh + 8

  // Weekly trend table (if data available)
  if (trendData.length > 0) {
    doc.setFontSize(10)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(15, 23, 42)
    doc.text("Weekly Threat Trend", 14, y)
    y += 4

    // ASCII-style mini bar chart using filled rectangles
    const chartH = 40
    const chartW = pageWidth - 28
    const barCount = Math.min(trendData.length, 12)
    const visibleData = trendData.slice(-barCount)
    const maxVal = Math.max(...visibleData.map((w) => w.CRITICAL + w.HIGH + w.MEDIUM + w.LOW), 1)
    const barW = (chartW - 10) / barCount
    const chartX = 14
    const chartY = y

    // Chart background
    doc.setFillColor(248, 250, 252)
    doc.rect(chartX, chartY, chartW, chartH, "F")
    doc.setDrawColor(226, 232, 240)
    doc.rect(chartX, chartY, chartW, chartH)

    // Grid lines (4 horizontal)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.2)
    for (let g = 1; g <= 4; g++) {
      const gy = chartY + chartH - (g / 4) * chartH
      doc.line(chartX + 5, gy, chartX + chartW, gy)
      doc.setFontSize(5)
      doc.setTextColor(148, 163, 184)
      doc.text(String(Math.round((g / 4) * maxVal)), chartX + 1, gy + 1)
    }

    // Stacked bars
    visibleData.forEach((week, i) => {
      const bx = chartX + 5 + i * barW + barW * 0.1
      const bw2 = barW * 0.8
      const total = week.CRITICAL + week.HIGH + week.MEDIUM + week.LOW
      let stackY = chartY + chartH

      const segments: Array<{ val: number; color: [number, number, number] }> = [
        { val: week.LOW, color: [187, 247, 208] },
        { val: week.MEDIUM, color: [253, 246, 178] },
        { val: week.HIGH, color: [254, 215, 170] },
        { val: week.CRITICAL, color: [254, 202, 202] },
      ]

      for (const seg of segments) {
        if (seg.val > 0) {
          const segH = (seg.val / maxVal) * chartH
          stackY -= segH
          doc.setFillColor(...seg.color)
          doc.rect(bx, stackY, bw2, segH, "F")
        }
      }

      // Week label
      doc.setFontSize(5)
      doc.setTextColor(100, 116, 139)
      const label = week.week.slice(5) // "MM-DD"
      doc.text(label, bx + bw2 / 2, chartY + chartH + 4, { align: "center" })

      // Total on top
      if (total > 0) {
        doc.setFontSize(5)
        doc.setTextColor(30, 41, 59)
        doc.text(String(total), bx + bw2 / 2, chartY + chartH - (total / maxVal) * chartH - 1, { align: "center" })
      }
    })

    // Legend
    const legendY = chartY + chartH + 8
    const legendItems: Array<{ label: string; color: [number, number, number] }> = [
      { label: "Critical", color: [254, 202, 202] },
      { label: "High", color: [254, 215, 170] },
      { label: "Medium", color: [253, 246, 178] },
      { label: "Low", color: [187, 247, 208] },
    ]
    legendItems.forEach((item, i) => {
      const lx = chartX + 5 + i * 30
      doc.setFillColor(...item.color)
      doc.rect(lx, legendY, 5, 3, "F")
      doc.setFontSize(6)
      doc.setTextColor(71, 85, 105)
      doc.text(item.label, lx + 7, legendY + 3)
    })

    y = legendY + 10

    // Trend data table
    autoTable(doc, {
      startY: y,
      head: [["Week", "Critical", "High", "Medium", "Low", "Total"]],
      body: visibleData.map((w) => [
        w.week,
        String(w.CRITICAL),
        String(w.HIGH),
        String(w.MEDIUM),
        String(w.LOW),
        String(w.CRITICAL + w.HIGH + w.MEDIUM + w.LOW),
      ]),
      styles: { fontSize: 8, cellPadding: 3, halign: "center" },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: "left", cellWidth: 30 },
        1: { cellWidth: 22 },
        2: { cellWidth: 22 },
        3: { cellWidth: 22 },
        4: { cellWidth: 22 },
        5: { cellWidth: 22, fontStyle: "bold" },
      },
      margin: { left: 14, right: 14 },
      didDrawPage: (data) => {
        drawFooter(doc, data.pageNumber, 999, pageWidth)
      },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  } else {
    // No trend data yet
    doc.setFontSize(8)
    doc.setFont("helvetica", "normal")
    doc.setTextColor(148, 163, 184)
    doc.text("No weekly trend data available yet. Trend data appears after the project has been active for at least one week.", 14, y, { maxWidth: pageWidth - 28 })
    y += 14
  }

  // ── PAGE 2: Analysis history across all models ──
  if (allModels.length > 1) {
    doc.addPage()
    await drawHeader(doc, logo, pageWidth,
      "Analysis History",
      `${project.name}  |  All Threat Model Runs`
    )

    autoTable(doc, {
      startY: 30,
      head: [["Version", "Name", "Date", "Total", "Critical", "High", "Medium", "Low"]],
      body: allModels.map((m) => {
        const mt = m.threats
        return [
          `v${m.version}`,
          safeStr(m.name ?? "Analysis"),
          new Date(m.createdAt).toLocaleDateString(),
          String(mt.length),
          String(mt.filter((t) => t.riskLevel === "CRITICAL").length),
          String(mt.filter((t) => t.riskLevel === "HIGH").length),
          String(mt.filter((t) => t.riskLevel === "MEDIUM").length),
          String(mt.filter((t) => t.riskLevel === "LOW").length),
        ]
      }),
      styles: { fontSize: 8, cellPadding: 3, halign: "center" },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 14 },
        1: { cellWidth: 50, halign: "left" },
        2: { cellWidth: 28 },
        3: { cellWidth: 16 },
        4: { cellWidth: 18 },
        5: { cellWidth: 14 },
        6: { cellWidth: 18 },
        7: { cellWidth: 14 },
      },
      margin: { left: 14, right: 14 },
      didDrawPage: (data) => {
        drawFooter(doc, data.pageNumber, 999, pageWidth)
      },
    })
  }

  // Fix page numbers
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    drawFooter(doc, p, totalPages, pageWidth)
  }

  doc.save(buildPdfFilename(project, "trends_report"))
}
