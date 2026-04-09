"use client"

import { useEffect, useState } from "react"
import { RefreshCw, Newspaper, WifiOff } from "lucide-react"
import ReactMarkdown from "react-markdown"
import { cn } from "@/lib/utils"

interface BriefingTabProps {
  color: string
}

export default function BriefingTab({ color }: BriefingTabProps) {
  const [briefing, setBriefing] = useState<string | null>(null)
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadBriefing() {
    try {
      const res = await fetch("/api/scholar/briefing")
      const json = await res.json()
      setBriefing(json.briefing)
      setGeneratedAt(json.generatedAt)
    } catch {
      // silent
    }
    setLoading(false)
  }

  async function refresh() {
    setRefreshing(true)
    setError(null)
    try {
      const res = await fetch("/api/scholar/briefing", { method: "POST" })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        setError(json.error || "Failed to generate briefing.")
        setRefreshing(false)
        return
      }
      const json = await res.json()
      setBriefing(json.briefing)
      setGeneratedAt(json.generatedAt)
    } catch {
      setError("Network error. Check your connection.")
    }
    setRefreshing(false)
  }

  useEffect(() => { loadBriefing() }, [])

  function formatTime(iso: string) {
    const d = new Date(iso)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return "just now"
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}h ago`
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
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
          <h2 className="text-sm font-semibold text-white">Morning Briefing</h2>
          {generatedAt && (
            <p className="text-[10px] text-white/30">
              Generated {formatTime(generatedAt)}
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
          {refreshing ? "Generating..." : "Refresh"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 px-3 py-2.5 bg-red-500/10 border border-red-500/20 rounded-xl">
          <WifiOff className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-red-400">{error}</p>
        </div>
      )}

      {/* Briefing content */}
      {briefing ? (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl p-4">
          <div className="prose prose-invert prose-sm max-w-none chat-prose">
            <ReactMarkdown>{briefing}</ReactMarkdown>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-white/20">
          <Newspaper className="w-8 h-8 mb-2" />
          <p className="text-sm">No briefing generated yet</p>
          <p className="text-xs mt-1">Hit Refresh to generate your daily study brief</p>
        </div>
      )}
    </div>
  )
}
