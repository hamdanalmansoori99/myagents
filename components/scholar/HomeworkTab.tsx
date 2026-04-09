"use client"

import { useEffect, useState } from "react"
import { RefreshCw, MessageSquare, AlertTriangle, CheckCircle, Clock, Minus, WifiOff } from "lucide-react"
import type { ScholarAssignment } from "@/lib/types"
import { cn } from "@/lib/utils"
import GradeOverview from "./GradeOverview"

interface HomeworkTabProps {
  color: string
  onAskScholar: (prompt: string) => void
}

const STATUS_CONFIG = {
  overdue: { label: "Overdue", icon: AlertTriangle, className: "text-red-400 bg-red-400/10 border-red-400/20" },
  upcoming: { label: "Upcoming", icon: Clock, className: "text-amber-400 bg-amber-400/10 border-amber-400/20" },
  graded: { label: "Graded", icon: CheckCircle, className: "text-green-400 bg-green-400/10 border-green-400/20" },
  no_due_date: { label: "No Date", icon: Minus, className: "text-white/40 bg-white/5 border-white/10" },
} as const

export default function HomeworkTab({ color, onAskScholar }: HomeworkTabProps) {
  const [assignments, setAssignments] = useState<ScholarAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function loadData() {
    try {
      const res = await fetch("/api/scholar/data?type=assignments")
      const json = await res.json()
      if (json.data) {
        setAssignments(json.data)
        setFetchedAt(json.fetchedAt)
        setError(null)
      }
    } catch {
      // silent — just keep existing state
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

  // Group by course
  const grouped = assignments.reduce<Record<string, ScholarAssignment[]>>((acc, a) => {
    if (!acc[a.courseName]) acc[a.courseName] = []
    acc[a.courseName].push(a)
    return acc
  }, {})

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
          <h2 className="text-sm font-semibold text-white">Assignments</h2>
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

      {/* Grade overview */}
      {assignments.length > 0 && (
        <GradeOverview assignments={assignments} color={color} />
      )}

      {assignments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-white/20">
          <Clock className="w-8 h-8 mb-2" />
          <p className="text-sm">No assignments found</p>
          <p className="text-xs mt-1">Hit Refresh to sync from Blackboard</p>
        </div>
      ) : (
        Object.entries(grouped).map(([courseName, items]) => (
          <div key={courseName} className="space-y-2">
            <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider">
              {courseName}
            </h3>
            {items.map((a) => {
              const cfg = STATUS_CONFIG[a.status]
              const Icon = cfg.icon
              return (
                <div
                  key={a.id}
                  className="bg-white/[0.03] border border-white/5 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white font-medium truncate">
                        {a.name}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className={cn("inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border", cfg.className)}>
                          <Icon className="w-2.5 h-2.5" />
                          {cfg.label}
                        </span>
                        {a.dueDate && (
                          <span className="text-[10px] text-white/30">
                            Due: {new Date(a.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                          </span>
                        )}
                        {a.pointsPossible > 0 && (
                          <span className="text-[10px] text-white/30">
                            {a.score !== null ? `${a.score}/${a.pointsPossible}` : `${a.pointsPossible} pts`}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        onAskScholar(
                          `Help me with the assignment "${a.name}" for ${a.courseName}.${a.dueDate ? ` It's due ${new Date(a.dueDate).toLocaleDateString()}.` : ""}${a.instructions ? ` Instructions: ${a.instructions.substring(0, 200)}` : ""} Give me the full solution.`
                        )
                      }
                      className="flex-shrink-0 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                      style={{ color }}
                      title="Ask Scholar"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ))
      )}
    </div>
  )
}
