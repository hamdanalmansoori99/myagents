import type { ScholarContentItem, ScholarMaterial, ScholarAssignment } from "./types"

const BB_URL = process.env.BB_URL || "https://blackboard.adu.ac.ae"

export interface BbCourse {
  id: string
  courseId: string
  name: string
}

interface BbBlackboardData {
  user: { name: string; email: string; studentId: string }
  courses: BbCourse[]
  assignments: ScholarAssignment[]
  fetchedAt: string
}

export interface BbFullScholarData extends BbBlackboardData {
  courseContents: Record<string, ScholarContentItem[]>
  materialSummaries: ScholarMaterial[]
}

async function bbFetch(path: string, cookie: string) {
  const res = await fetch(`${BB_URL}${path}`, {
    headers: { Cookie: `BbRouter=${cookie}` },
    redirect: "follow",
  })
  if (!res.ok) return null
  return res.json()
}

// --- Content categorization ---

const HANDLER_CATEGORY: Record<string, ScholarContentItem["category"]> = {
  "resource/x-bb-file": "file",
  "resource/x-bb-document": "document",
  "resource/x-bb-lesson": "lesson",
  "resource/x-bb-assignment": "assignment",
  "resource/x-bb-asmt-test-link": "assignment",
  "resource/x-bb-externallink": "link",
  "resource/x-bb-folder": "folder",
  "resource/x-bb-blti-link": "tool",
  "resource/x-bb-courselink": "other",
}

function categorize(handlerId: string): ScholarContentItem["category"] {
  return HANDLER_CATEGORY[handlerId] || "other"
}

const SKIP_TITLES = new Set([
  "welcome students!",
  "course syllabus",
  "pearson lti 1.3 (course tool)",
])

function shouldSkip(item: any): boolean {
  if (!item.title) return true
  if (SKIP_TITLES.has(item.title.toLowerCase())) return true
  if (item.availability?.available === "No") return true
  // Skip very old content (before 6 months ago)
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  if (item.modified && new Date(item.modified) < sixMonthsAgo) return true
  return false
}

// --- Recursive content fetcher ---

async function fetchContentsRecursive(
  cookie: string,
  courseId: string,
  courseName: string,
  parentId: string | null,
  path: string,
  depth: number = 0
): Promise<ScholarContentItem[]> {
  if (depth > 3) return []

  const data = await bbFetch(path, cookie)
  if (!data?.results) return []

  const items: ScholarContentItem[] = []

  for (const item of data.results) {
    if (shouldSkip(item)) continue

    const handlerId = item.contentHandler?.id || ""
    const cat = categorize(handlerId)

    // For blti-link (Turnitin etc.), check if it's actually an assignment
    const effectiveCategory =
      cat === "tool" && (item.contentHandler?.grading?.due || item.contentHandler?.score?.possible)
        ? "assignment"
        : cat

    const contentItem: ScholarContentItem = {
      id: item.id,
      title: item.title,
      description: item.description || undefined,
      courseId,
      courseName,
      parentId,
      category: effectiveCategory,
      mimeType: item.contentHandler?.file?.mimeType || undefined,
      fileName: item.contentHandler?.file?.fileName || undefined,
      hasAttachments: !!item.contentHandler?.file,
      created: item.created,
      modified: item.modified,
    }

    if (effectiveCategory !== "folder" && effectiveCategory !== "other") {
      items.push(contentItem)
    }

    // Recurse into folders and lessons
    if (item.hasChildren) {
      const children = await fetchContentsRecursive(
        cookie,
        courseId,
        courseName,
        item.id,
        `/learn/api/public/v1/courses/${courseId}/contents/${item.id}/children?limit=100`,
        depth + 1
      )
      items.push(...children)
    }
  }

  return items
}

export async function fetchCourseContents(
  cookie: string,
  courseId: string,
  courseName: string
): Promise<ScholarContentItem[]> {
  return fetchContentsRecursive(
    cookie,
    courseId,
    courseName,
    null,
    `/learn/api/public/v1/courses/${courseId}/contents?limit=100`,
    0
  )
}

// --- PDF download + text extraction ---

export async function downloadAndExtractPDF(
  cookie: string,
  courseId: string,
  contentId: string
): Promise<{ text: string; pages: number } | null> {
  try {
    // Get attachments list
    const attachments = await bbFetch(
      `/learn/api/public/v1/courses/${courseId}/contents/${contentId}/attachments`,
      cookie
    )
    if (!attachments?.results?.length) return null

    const pdf = attachments.results.find(
      (a: any) => a.mimeType === "application/pdf"
    )
    if (!pdf) return null

    // Download PDF (follows redirect)
    const res = await fetch(
      `${BB_URL}/learn/api/public/v1/courses/${courseId}/contents/${contentId}/attachments/${pdf.id}/download`,
      {
        headers: { Cookie: `BbRouter=${cookie}` },
        redirect: "follow",
      }
    )
    if (!res.ok) return null

    const buffer = Buffer.from(await res.arrayBuffer())

    // Skip files > 10MB
    if (buffer.length > 10 * 1024 * 1024) return null

    const pdfParseModule = await import("pdf-parse")
    const pdfParse = (pdfParseModule as any).default || pdfParseModule
    const result = await pdfParse(buffer)

    return {
      text: result.text.substring(0, 3000), // Cap at 3000 chars
      pages: result.numpages,
    }
  } catch {
    return null
  }
}

// --- Original gradebook-only fetch ---

export async function fetchBlackboardData(
  cookie: string
): Promise<BbBlackboardData | null> {
  const me = await bbFetch("/learn/api/public/v1/users/me", cookie)
  if (!me || me.status === 401) return null

  const userId = me.id as string
  const user = {
    name: `${me.name?.given || ""} ${me.name?.family || ""}`.trim(),
    email: me.contact?.email || "",
    studentId: me.studentId || "",
  }

  const enrollments = await bbFetch(
    `/learn/api/public/v1/users/${userId}/courses?limit=50`,
    cookie
  )
  if (!enrollments?.results) return null

  const threeMonthsAgo = new Date()
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3)

  const activeCourseIds = enrollments.results
    .filter(
      (e: any) =>
        e.availability?.available === "Yes" &&
        e.lastAccessed &&
        new Date(e.lastAccessed) > threeMonthsAgo
    )
    .map((e: any) => e.courseId as string)

  const courses: BbCourse[] = []
  await Promise.all(
    activeCourseIds.map(async (cid: string) => {
      const course = await bbFetch(
        `/learn/api/public/v1/courses/${cid}`,
        cookie
      )
      if (course && !course.status) {
        courses.push({ id: course.id, courseId: course.courseId, name: course.name })
      }
    })
  )

  // Gradebook assignments
  const assignments: ScholarAssignment[] = []
  const now = new Date()

  await Promise.all(
    courses.map(async (course) => {
      const [columns, grades] = await Promise.all([
        bbFetch(`/learn/api/public/v1/courses/${course.id}/gradebook/columns?limit=50`, cookie),
        bbFetch(`/learn/api/public/v1/courses/${course.id}/gradebook/users/${userId}`, cookie),
      ])

      if (!columns?.results) return

      const gradeMap = new Map<string, number | null>()
      if (grades?.results) {
        for (const g of grades.results) gradeMap.set(g.columnId, g.score ?? null)
      }

      for (const col of columns.results) {
        const dueDate = col.grading?.due || null
        const score = gradeMap.get(col.id) ?? null
        let status: ScholarAssignment["status"] = "no_due_date"
        if (dueDate) {
          if (score !== null) status = "graded"
          else if (new Date(dueDate) < now) status = "overdue"
          else status = "upcoming"
        }
        assignments.push({
          id: col.id,
          name: col.name,
          courseName: course.name,
          courseId: course.id,
          dueDate,
          pointsPossible: col.score?.possible || 0,
          score,
          status,
          source: "gradebook",
        })
      }
    })
  )

  assignments.sort((a, b) => {
    const order = { upcoming: 0, overdue: 1, no_due_date: 2, graded: 3 }
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status]
    if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    return 0
  })

  return { user, courses, assignments, fetchedAt: new Date().toISOString() }
}

// --- Full Scholar data: gradebook + content tree + PDF extraction ---

export async function fetchFullScholarData(
  cookie: string
): Promise<BbFullScholarData | null> {
  const base = await fetchBlackboardData(cookie)
  if (!base) return null

  const courseContents: Record<string, ScholarContentItem[]> = {}
  const materialSummaries: ScholarMaterial[] = []

  // Fetch contents for all courses (limit concurrency to 3)
  const courseQueue = [...base.courses]
  const processNext = async () => {
    while (courseQueue.length > 0) {
      const course = courseQueue.shift()!
      const contents = await fetchCourseContents(cookie, course.id, course.name)
      courseContents[course.id] = contents

      // Merge content-tree assignments into assignments array
      const gradebookNames = new Set(
        base.assignments.filter((a) => a.courseId === course.id).map((a) => a.name.toLowerCase())
      )
      for (const item of contents) {
        if (item.category === "assignment" && !gradebookNames.has(item.title.toLowerCase())) {
          base.assignments.push({
            id: item.id,
            name: item.title,
            courseName: item.courseName,
            courseId: item.courseId,
            dueDate: null,
            pointsPossible: 0,
            score: null,
            status: "no_due_date",
            source: "content",
            instructions: item.description,
          })
        }
      }

      // Extract text from PDFs (limit to 5 per course)
      const pdfItems = contents
        .filter((c) => c.mimeType === "application/pdf" || c.category === "document")
        .slice(0, 5)

      for (const pdfItem of pdfItems) {
        const extracted = await downloadAndExtractPDF(cookie, course.id, pdfItem.id)
        if (extracted && extracted.text.trim().length > 50) {
          materialSummaries.push({
            courseId: course.id,
            courseName: course.name,
            contentId: pdfItem.id,
            title: pdfItem.title,
            textPreview: extracted.text.substring(0, 2000),
            pages: extracted.pages,
          })
        }
      }
    }
  }

  // Run 3 workers in parallel
  await Promise.all([processNext(), processNext(), processNext()])

  // Re-sort assignments
  base.assignments.sort((a, b) => {
    const order = { upcoming: 0, overdue: 1, no_due_date: 2, graded: 3 }
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status]
    if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    return 0
  })

  return {
    ...base,
    courseContents,
    materialSummaries,
  }
}
