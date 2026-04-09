"use client"

import { cn } from "@/lib/utils"
import type { AgentStatus, AgentSlug } from "@/lib/types"
import { AGENT_PERSONALITIES } from "@/lib/types"

const statusConfig: Record<
  AgentStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  idle: {
    label: "Idle",
    dotClass: "bg-emerald-400",
    textClass: "text-emerald-400",
  },
  working: {
    label: "Working",
    dotClass: "border-2 border-t-transparent border-white animate-spin",
    textClass: "text-white",
  },
  alert: {
    label: "Alert",
    dotClass: "bg-orange-400 animate-pulse-alert",
    textClass: "text-orange-400",
  },
  error: {
    label: "Error",
    dotClass: "bg-red-400",
    textClass: "text-red-400",
  },
}

interface StatusBadgeProps {
  status: AgentStatus
  slug?: AgentSlug
  color?: string
}

export default function StatusBadge({ status, slug }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.idle
  const label = slug
    ? AGENT_PERSONALITIES[slug].statusLabels[status]
    : config.label

  return (
    <div className="flex items-center gap-2">
      <div
        className={cn(
          "w-2.5 h-2.5 rounded-full",
          config.dotClass
        )}
      />
      <span className={cn("text-xs font-medium", config.textClass)}>
        {label}
      </span>
    </div>
  )
}
