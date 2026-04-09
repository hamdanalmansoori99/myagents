"use client"

import type { ScholarAssignment } from "@/lib/types"

interface GradeOverviewProps {
  assignments: ScholarAssignment[]
  color: string
}

export default function GradeOverview({ assignments, color }: GradeOverviewProps) {
  const graded = assignments.filter(
    (a) => a.status === "graded" && a.score !== null && a.pointsPossible > 0
  )

  if (graded.length === 0) return null

  // Group by course
  const byCourse: Record<string, { name: string; totalScore: number; totalPossible: number; count: number }> = {}
  for (const a of graded) {
    if (!byCourse[a.courseName]) {
      byCourse[a.courseName] = { name: a.courseName, totalScore: 0, totalPossible: 0, count: 0 }
    }
    byCourse[a.courseName].totalScore += a.score!
    byCourse[a.courseName].totalPossible += a.pointsPossible
    byCourse[a.courseName].count++
  }

  const courseStats = Object.values(byCourse)
    .map((c) => ({ ...c, average: (c.totalScore / c.totalPossible) * 100 }))
    .sort((a, b) => b.average - a.average)

  const overallScore = graded.reduce((sum, a) => sum + a.score!, 0)
  const overallPossible = graded.reduce((sum, a) => sum + a.pointsPossible, 0)
  const overallAverage = overallPossible > 0 ? (overallScore / overallPossible) * 100 : 0

  function barColor(avg: number) {
    if (avg >= 80) return color
    if (avg >= 60) return "#FFB800"
    return "#FF4444"
  }

  return (
    <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
      {/* Overall */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[10px] text-white/40 uppercase tracking-wider">Overall Average</p>
          <p className="text-xl font-bold" style={{ color: barColor(overallAverage) }}>
            {overallAverage.toFixed(1)}%
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-white/30">{graded.length} graded</p>
          <p className="text-[10px] text-white/30">{courseStats.length} courses</p>
        </div>
      </div>

      {/* Per-course bars */}
      <div className="space-y-2">
        {courseStats.map((course) => {
          const bc = barColor(course.average)
          return (
            <div key={course.name}>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="text-white/60 truncate flex-1 mr-2">
                  {course.name.replace(/_\d+_AD.*$/, "").replace(/_/g, " ")}
                </span>
                <span className="text-white/40 flex-shrink-0">
                  {course.average.toFixed(0)}% <span className="text-white/20">({course.count})</span>
                </span>
              </div>
              <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(course.average, 100)}%`,
                    backgroundColor: bc,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
