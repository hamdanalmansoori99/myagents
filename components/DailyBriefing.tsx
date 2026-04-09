"use client"

import { AGENT_COLORS, AGENT_PERSONALITIES, getRankTitle, type AgentSlug } from "@/lib/types"
import { Clock } from "lucide-react"
import { AGENT_CHARACTERS } from "@/components/agents"

interface AgentSummary {
  slug: AgentSlug
  name: string
  status: string
  xp: number
  level: number
  recentLogs: {
    action: string
    createdAt: string
    details: any
  }[]
  taskCount: number
  completedTasks: number
}

interface DailyBriefingProps {
  agentSummaries: AgentSummary[]
}

export default function DailyBriefing({ agentSummaries }: DailyBriefingProps) {
  if (agentSummaries.length === 0) {
    return (
      <div className="text-center py-12 text-white/20">
        <p>No briefing data available yet.</p>
        <p className="text-sm mt-1">Trigger a cron job to generate the first briefing.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {agentSummaries.map((summary) => {
        const color = AGENT_COLORS[summary.slug]
        const personality = AGENT_PERSONALITIES[summary.slug]
        const Character = AGENT_CHARACTERS[summary.slug]
        const rank = getRankTitle(summary.slug, summary.level)

        return (
          <div
            key={summary.slug}
            className={`glass-card overflow-hidden ${personality.bgPatternClass}`}
          >
            {/* Gradient top bar */}
            <div
              className="h-1"
              style={{
                background: `linear-gradient(90deg, ${personality.gradientFrom}, ${personality.gradientTo})`,
              }}
            />
            <div className="relative z-10 p-5">
              <div className="flex items-center gap-3 mb-1">
                <Character variant="avatar" />
                <div>
                  <h3 className="font-medium text-sm" style={{ color }}>
                    {summary.name}
                  </h3>
                  <p className="text-[10px] text-white/30">{rank}</p>
                </div>
              </div>
              <p
                className="text-[10px] italic mb-3"
                style={{ color: `${color}60` }}
              >
                {personality.tagline}
              </p>

              <div className="space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-white/40">Tasks</span>
                  <span className="text-white/70">
                    {summary.completedTasks}/{summary.taskCount}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-white/40">XP Today</span>
                  <span style={{ color }}>+{summary.xp} XP</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-white/40">Level</span>
                  <span className="text-white/70">{summary.level}</span>
                </div>

                {summary.recentLogs.length > 0 && (
                  <div className="pt-2 border-t border-white/5">
                    <p className="text-[10px] text-white/30 uppercase mb-1.5">
                      Recent Activity
                    </p>
                    {summary.recentLogs.slice(0, 3).map((log, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 text-xs text-white/40 mb-1"
                      >
                        <Clock className="w-3 h-3" />
                        <span className="truncate">{log.action}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
