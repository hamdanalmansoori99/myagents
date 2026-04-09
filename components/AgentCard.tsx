"use client"

import Link from "next/link"
import StatusBadge from "@/components/StatusBadge"
import XPBar from "@/components/XPBar"
import { cn } from "@/lib/utils"
import {
  AGENT_COLORS,
  AGENT_PERSONALITIES,
  getRankTitle,
  type AgentSlug,
  type AgentStatus,
} from "@/lib/types"
import { AGENT_CHARACTERS } from "@/components/agents"

interface AgentCardProps {
  agent: {
    id: string
    name: string
    slug: string
    description: string | null
    status: string
    xp: number
    level: number
    _count: {
      tasks: number
      conversations: number
    }
  }
}

export default function AgentCard({ agent }: AgentCardProps) {
  const slug = agent.slug as AgentSlug
  const color = AGENT_COLORS[slug] || "#ffffff"
  const personality = AGENT_PERSONALITIES[slug]
  const Character = AGENT_CHARACTERS[slug]
  const rank = getRankTitle(slug, agent.level)

  return (
    <Link href={`/agent/${agent.slug}`} className="block group">
      <div
        className={cn(
          "glass-card relative transition-all duration-300",
          "hover:border-white/10 hover:bg-dark-card-hover",
          personality.bgPatternClass
        )}
        style={{
          ["--glow-color" as string]: color,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.boxShadow = `0 0 20px ${color}20, 0 0 40px ${color}10`
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.boxShadow = "none"
        }}
      >
        {/* Top gradient accent bar */}
        <div
          className="h-1 rounded-t-2xl"
          style={{
            background: `linear-gradient(90deg, ${personality.gradientFrom}, ${personality.gradientTo})`,
          }}
        />

        <div className="relative z-10 p-5">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="font-semibold text-white text-lg">{agent.name}</h3>
              <p
                className="text-xs italic mt-0.5"
                style={{ color: `${color}90` }}
              >
                {personality.tagline}
              </p>
            </div>

            {/* Character SVG — hidden on mobile */}
            <div className="hidden sm:block -mt-2 -mr-1 group-hover:scale-110 transition-transform duration-300">
              <Character variant="card" className="opacity-80 group-hover:opacity-100 transition-opacity" />
            </div>
          </div>

          <div className="flex items-center gap-3 mb-3">
            <StatusBadge status={agent.status as AgentStatus} slug={slug} color={color} />
            <span className="text-[10px] text-white/30">|</span>
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: `${color}15`,
                color,
              }}
            >
              {rank}
            </span>
            <span className="text-[10px] text-white/30">|</span>
            <span className="text-xs text-white/40">
              {agent._count.tasks} tasks
            </span>
          </div>

          {agent.description && (
            <p className="text-sm text-white/50 mb-4 line-clamp-2">
              {agent.description}
            </p>
          )}

          <XPBar xp={agent.xp} level={agent.level} color={color} slug={slug} />
        </div>
      </div>
    </Link>
  )
}
