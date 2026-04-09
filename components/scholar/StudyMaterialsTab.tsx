"use client"

import { useEffect, useState } from "react"
import { RefreshCw, MessageSquare, FileText, BookOpen, Link, ChevronDown, ChevronRight, WifiOff } from "lucide-react"
import type { ScholarContentItem, ScholarMaterial } from "@/lib/types"
import { cn } from "@/lib/utils"

interface StudyMaterialsTabProps {
  color: string
  onAskScholar: (prompt: string) => void
}

interface CourseData {
  courseId: string
  courseName: string
  contents: ScholarContentItem[]
  materials: ScholarMaterial[]
}

const CATEGORY_ICON: Record<string, typeof FileText> = {
  document: FileText,
  file: FileText,
  lesson: BookOpen,
  link: Link,
  assignment: BookOpen,
}

export default function StudyMaterialsTab({ color, onAskScholar }: StudyMaterialsTabProps) {
  const [courses, setCourses] = useState<{ id: string; courseId: string; name: string }[]>([])
  const [courseData, setCourseData] = useState<Record<string, CourseData>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function loadData() {
    try {
      const [coursesRes, materialsRes] = await Promise.all([
        fetch("/api/scholar/data?type=courses"),
        fetch("/api/scholar/data?type=materials"),
      ])
      const coursesJson = await coursesRes.json()
      const materialsJson = await materialsRes.json()

      const courseList = (coursesJson.data || []) as { id: string; courseId: string; name: string }[]
      const materialList = (materialsJson.data || []) as ScholarMaterial[]
      setFetchedAt(coursesJson.fetchedAt || materialsJson.fetchedAt)

      setCourses(courseList)

      // Fetch contents per course
      const dataMap: Record<string, CourseData> = {}
      const expandMap: Record<string, boolean> = {}

      await Promise.all(
        courseList.map(async (c) => {
          const contentsRes = await fetch(`/api/scholar/data?type=contents&courseId=${c.id}`)
          const contentsJson = await contentsRes.json()
          dataMap[c.id] = {
            courseId: c.id,
            courseName: c.name,
            contents: (contentsJson.data || []) as ScholarContentItem[],
            materials: materialList.filter((m) => m.courseId === c.id),
          }
          expandMap[c.id] = true
        })
      )

      setCourseData(dataMap)
      setExpanded(expandMap)
    } catch {
      // silent — keep existing state
    }
    setLoading(false)
  }

  async function refresh() {
    setRefreshing(true)
    setError(null)
    try {
      const res = await fetch("/api/scholar/refresh", { method: "POST" })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        if (res.status === 401) {
          setError("Blackboard session expired. Update your cookie in Settings.")
        } else if (res.status === 400) {
          setError("No Blackboard cookie configured. Go to Settings to connect.")
        } else {
          setError(json.error || "Sync failed. Try again later.")
        }
        setRefreshing(false)
        return
      }
      await loadData()
    } catch {
      setError("Network error. Check your connection.")
    }
    setRefreshing(false)
  }

  useEffect(() => { loadData() }, [])

  function toggleCourse(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <RefreshCw className="w-5 h-5 animate-spin text-white/20" />
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Study Materials</h2>
          {fetchedAt && (
            <p className="text-[10px] text-white/30">
              Last synced: {new Date(fetchedAt).toLocaleString()}
            </p>
          )}
        </div>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors disabled:opacity-50"
          style={{ color }}
        >
          <RefreshCw className={cn("w-3 h-3", refreshing && "animate-spin")} />
          {refreshing ? "Syncing..." : "Refresh"}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-2 px-3 py-2.5 bg-red-500/10 border border-red-500/20 rounded-xl">
          <WifiOff className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs text-red-400">{error}</p>
            {error.includes("Settings") && (
              <a href="/settings" className="text-[10px] text-red-400/60 underline mt-0.5 inline-block">
                Open Settings
              </a>
            )}
          </div>
        </div>
      )}

      {courses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-white/20">
          <FileText className="w-8 h-8 mb-2" />
          <p className="text-sm">No courses found</p>
          <p className="text-xs mt-1">Hit Refresh to sync from Blackboard</p>
        </div>
      ) : (
        courses.map((course) => {
          const data = courseData[course.id]
          if (!data) return null
          const isOpen = expanded[course.id]
          const totalItems = data.contents.length
          const pdfCount = data.materials.length

          return (
            <div key={course.id} className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
              {/* Course header */}
              <button
                onClick={() => toggleCourse(course.id)}
                className="w-full flex items-center gap-2 px-4 py-3 hover:bg-white/[0.02] transition-colors"
              >
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-white/30" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-white/30" />
                )}
                <span className="text-sm font-medium text-white flex-1 text-left truncate">
                  {course.name}
                </span>
                <span className="text-[10px] text-white/30">
                  {totalItems} items{pdfCount > 0 && ` · ${pdfCount} PDFs`}
                </span>
              </button>

              {/* Course contents */}
              {isOpen && (
                <div className="border-t border-white/5 divide-y divide-white/5">
                  {data.contents.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-white/20">No materials found</p>
                  ) : (
                    data.contents.map((item) => {
                      const Icon = CATEGORY_ICON[item.category] || FileText
                      const material = data.materials.find((m) => m.contentId === item.id)

                      return (
                        <div key={item.id} className="px-4 py-2.5 space-y-1.5">
                          <div className="flex items-start gap-2">
                            <Icon className="w-3.5 h-3.5 text-white/25 mt-0.5 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-white/80 truncate">{item.title}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] text-white/20 capitalize">{item.category}</span>
                                {item.fileName && (
                                  <span className="text-[10px] text-white/20">{item.fileName}</span>
                                )}
                                {item.modified && (
                                  <span className="text-[10px] text-white/20">
                                    {new Date(item.modified).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                onAskScholar(
                                  `Tell me about the study material "${item.title}" from ${item.courseName}.${material ? ` Here's a preview of the content: ${material.textPreview.substring(0, 300)}` : ""} Explain the key concepts and what I should focus on.`
                                )
                              }
                              className="flex-shrink-0 p-1 rounded-lg hover:bg-white/5 transition-colors"
                              style={{ color }}
                              title="Ask Scholar"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </button>
                          </div>

                          {/* PDF preview */}
                          {material && (
                            <div className="ml-5.5 bg-white/[0.03] border border-white/5 rounded-lg px-3 py-2">
                              <p className="text-[10px] font-medium text-white/40 mb-1">
                                AI Summary · {material.pages} pages
                              </p>
                              <p className="text-[11px] text-white/50 line-clamp-3 leading-relaxed">
                                {material.textPreview.substring(0, 200)}...
                              </p>
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
