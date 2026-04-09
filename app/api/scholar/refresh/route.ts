import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { fetchFullScholarData } from "@/lib/blackboard"

async function upsertCache(dataType: string, courseId: string | null, data: any, fetchedAt: Date) {
  const existing = await prisma.scholarCache.findFirst({
    where: { dataType, courseId },
  })
  if (existing) {
    await prisma.scholarCache.update({
      where: { id: existing.id },
      data: { data, fetchedAt },
    })
  } else {
    await prisma.scholarCache.create({
      data: { dataType, courseId, data, fetchedAt },
    })
  }
}

export async function POST() {
  const settings = await prisma.userSettings.findFirst()
  const bbCookie = (settings?.preferences as any)?.bbCookie as string | undefined

  if (!bbCookie) {
    return NextResponse.json({ error: "No Blackboard cookie configured" }, { status: 400 })
  }

  const data = await fetchFullScholarData(bbCookie)
  if (!data) {
    return NextResponse.json({ error: "Blackboard session expired" }, { status: 401 })
  }

  const now = new Date()

  await Promise.all([
    upsertCache("courses", null, data.courses, now),
    upsertCache("assignments", null, data.assignments, now),
    upsertCache("materials", null, data.materialSummaries, now),
    ...Object.entries(data.courseContents).map(([cid, contents]) =>
      upsertCache("contents", cid, contents, now)
    ),
  ])

  return NextResponse.json({
    success: true,
    courses: data.courses.length,
    assignments: data.assignments.length,
    materials: data.materialSummaries.length,
    fetchedAt: now.toISOString(),
  })
}
