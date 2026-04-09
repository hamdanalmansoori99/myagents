import { prisma } from "@/lib/prisma"
import type { ScholarAssignment, ScholarMaterial } from "@/lib/types"

const MAX_CHARS = 6000

export async function buildScholarContext(): Promise<string> {
  // Read all 3 cache entries in parallel
  const [coursesRow, assignmentsRow, materialsRow] = await Promise.all([
    prisma.scholarCache.findFirst({ where: { dataType: "courses", courseId: null } }),
    prisma.scholarCache.findFirst({ where: { dataType: "assignments", courseId: null } }),
    prisma.scholarCache.findFirst({ where: { dataType: "materials", courseId: null } }),
  ])

  // If no cached data at all, return empty — Scholar will use base prompt only
  if (!coursesRow && !assignmentsRow) return ""

  const courses = (coursesRow?.data ?? []) as unknown as { id: string; courseId: string; name: string }[]
  const assignments = (assignmentsRow?.data ?? []) as unknown as ScholarAssignment[]
  const materials = (materialsRow?.data ?? []) as unknown as ScholarMaterial[]

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  let ctx = `\n---SCHOLAR CONTEXT (auto-injected)---\nToday: ${today}\n`

  // Courses
  if (courses.length > 0) {
    ctx += `\nCourses (${courses.length}):\n`
    for (const c of courses) {
      ctx += `- ${c.name}\n`
    }
  }

  // Assignments grouped by status
  const overdue = assignments.filter((a) => a.status === "overdue")
  const upcoming = assignments.filter((a) => a.status === "upcoming")
  const graded = assignments.filter((a) => a.status === "graded")

  if (overdue.length > 0) {
    ctx += `\nOVERDUE (${overdue.length}):\n`
    for (const a of overdue) {
      const due = a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "no date"
      ctx += `- "${a.name}" | ${a.courseName} | Due: ${due} | ${a.pointsPossible} pts\n`
    }
  }

  if (upcoming.length > 0) {
    ctx += `\nUPCOMING (${upcoming.length}):\n`
    for (const a of upcoming) {
      const due = a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "no date"
      ctx += `- "${a.name}" | ${a.courseName} | Due: ${due} | ${a.pointsPossible} pts\n`
    }
  }

  if (graded.length > 0) {
    // Keep only recent 15 graded to save space
    const recentGraded = graded.slice(0, 15)
    ctx += `\nGRADED (showing ${recentGraded.length} of ${graded.length}):\n`
    for (const a of recentGraded) {
      const pct = a.pointsPossible > 0 ? ((a.score ?? 0) / a.pointsPossible * 100).toFixed(0) : "?"
      ctx += `- "${a.name}" | ${a.courseName} | ${a.score ?? "?"}/${a.pointsPossible} (${pct}%)\n`
    }
  }

  // Materials — keep up to 10, trim previews if over budget
  if (materials.length > 0) {
    const remaining = MAX_CHARS - ctx.length - 100 // reserve space for closing
    if (remaining > 200) {
      const topMaterials = materials.slice(0, 10)
      const previewLen = Math.min(200, Math.floor(remaining / topMaterials.length) - 60)

      if (previewLen > 30) {
        ctx += `\nSTUDY MATERIALS (${materials.length} total, showing ${topMaterials.length}):\n`
        for (const m of topMaterials) {
          const preview = m.textPreview?.substring(0, previewLen) ?? ""
          ctx += `- "${m.title}" (${m.courseName}): ${preview}...\n`
        }
      }
    }
  }

  ctx += `---END CONTEXT---\n`

  // Final safety truncation
  if (ctx.length > MAX_CHARS) {
    ctx = ctx.substring(0, MAX_CHARS - 20) + "\n---END CONTEXT---\n"
  }

  return ctx
}
