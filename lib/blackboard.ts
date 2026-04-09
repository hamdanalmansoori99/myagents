const BB_URL = process.env.BB_URL || "https://blackboard.adu.ac.ae"

interface BbCourse {
  id: string
  courseId: string
  name: string
}

interface BbAssignment {
  id: string
  name: string
  courseName: string
  courseId: string
  dueDate: string | null
  pointsPossible: number
  score: number | null
  status: "graded" | "upcoming" | "overdue" | "no_due_date"
}

interface BbContent {
  id: string
  title: string
  description?: string
  created: string
  modified: string
  contentHandler: { id: string }
  hasChildren?: boolean
}

interface BbBlackboardData {
  user: { name: string; email: string; studentId: string }
  courses: BbCourse[]
  assignments: BbAssignment[]
  fetchedAt: string
}

async function bbFetch(path: string, cookie: string) {
  const res = await fetch(`${BB_URL}${path}`, {
    headers: { Cookie: `BbRouter=${cookie}` },
  })
  if (!res.ok) return null
  return res.json()
}

export async function fetchBlackboardData(
  cookie: string
): Promise<BbBlackboardData | null> {
  // 1. Get current user
  const me = await bbFetch("/learn/api/public/v1/users/me", cookie)
  if (!me || me.status === 401) return null

  const userId = me.id as string
  const user = {
    name: `${me.name?.given || ""} ${me.name?.family || ""}`.trim(),
    email: me.contact?.email || "",
    studentId: me.studentId || "",
  }

  // 2. Get enrolled courses
  const enrollments = await bbFetch(
    `/learn/api/public/v1/users/${userId}/courses?limit=50`,
    cookie
  )
  if (!enrollments?.results) return null

  // Filter active courses (available=Yes, accessed in last 3 months)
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

  // 3. Get course details
  const courses: BbCourse[] = []
  await Promise.all(
    activeCourseIds.map(async (cid: string) => {
      const course = await bbFetch(
        `/learn/api/public/v1/courses/${cid}`,
        cookie
      )
      if (course && !course.status) {
        courses.push({
          id: course.id,
          courseId: course.courseId,
          name: course.name,
        })
      }
    })
  )

  // 4. Get gradebook columns (assignments with due dates) + grades
  const assignments: BbAssignment[] = []
  const now = new Date()

  await Promise.all(
    courses.map(async (course) => {
      const [columns, grades] = await Promise.all([
        bbFetch(
          `/learn/api/public/v1/courses/${course.id}/gradebook/columns?limit=50`,
          cookie
        ),
        bbFetch(
          `/learn/api/public/v1/courses/${course.id}/gradebook/users/${userId}`,
          cookie
        ),
      ])

      if (!columns?.results) return

      const gradeMap = new Map<string, number | null>()
      if (grades?.results) {
        for (const g of grades.results) {
          gradeMap.set(g.columnId, g.score ?? null)
        }
      }

      for (const col of columns.results) {
        const dueDate = col.grading?.due || null
        const score = gradeMap.get(col.id) ?? null
        let status: BbAssignment["status"] = "no_due_date"

        if (dueDate) {
          if (score !== null) {
            status = "graded"
          } else if (new Date(dueDate) < now) {
            status = "overdue"
          } else {
            status = "upcoming"
          }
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
        })
      }
    })
  )

  // Sort: upcoming first (by due date), then overdue, then graded
  assignments.sort((a, b) => {
    const order = { upcoming: 0, overdue: 1, no_due_date: 2, graded: 3 }
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status]
    if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    return 0
  })

  return {
    user,
    courses,
    assignments,
    fetchedAt: new Date().toISOString(),
  }
}
