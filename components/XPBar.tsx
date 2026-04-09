"use client"

import { cn } from "@/lib/utils"
import { XP_PER_LEVEL, getRankTitle } from "@/lib/types"
import type { AgentSlug } from "@/lib/types"

interface XPBarProps {
  xp: number
  level: number
  color: string
  slug?: AgentSlug
}

export default function XPBar({ xp, level, color, slug }: XPBarProps) {
  const xpIntoLevel = xp % XP_PER_LEVEL
  const progress = (xpIntoLevel / XP_PER_LEVEL) * 100
  const rank = slug ? getRankTitle(slug, level) : null

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          <div
            className={cn(
              "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2",
              progress > 95 && "animate-glow"
            )}
            style={{
              borderColor: color,
              color,
              "--glow-color": color,
            } as React.CSSProperties}
          >
            {level}
          </div>
          <span className="text-xs text-white/50">
            {rank ?? `Level ${level}`}
          </span>
        </div>
        <span className="text-xs text-white/40">
          {xpIntoLevel} / {XP_PER_LEVEL} XP
        </span>
      </div>
      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-1000 ease-out",
            progress > 90 && "animate-shimmer"
          )}
          style={{
            width: `${progress}%`,
            backgroundColor: color,
            boxShadow: `0 0 8px ${color}40`,
            ...(progress > 90
              ? {
                  backgroundImage: `linear-gradient(90deg, ${color}, ${color}CC, ${color})`,
                  backgroundSize: "200% 100%",
                }
              : {}),
          }}
        />
      </div>
    </div>
  )
}
