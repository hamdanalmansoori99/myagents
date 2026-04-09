import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get("type")
  const courseId = request.nextUrl.searchParams.get("courseId") || null

  if (!type) {
    return NextResponse.json({ error: "type param required" }, { status: 400 })
  }

  const cache = courseId
    ? await prisma.scholarCache.findFirst({
        where: { dataType: type, courseId },
      })
    : await prisma.scholarCache.findFirst({
        where: { dataType: type, courseId: null },
      })

  return NextResponse.json({
    data: cache?.data ?? null,
    fetchedAt: cache?.fetchedAt?.toISOString() ?? null,
  })
}
