export type AgentSlug = "scholar" | "trader" | "operator"

export type AgentStatus = "idle" | "working" | "alert" | "error"

export type TaskStatus = "pending" | "in_progress" | "completed" | "failed"

export type TaskPriority = "low" | "normal" | "high" | "urgent"

export const AGENT_COLORS: Record<AgentSlug, string> = {
  scholar: "#00C2FF",
  trader: "#00D68F",
  operator: "#FFB800",
}

export const AGENT_ICONS: Record<AgentSlug, string> = {
  scholar: "GraduationCap",
  trader: "TrendingUp",
  operator: "Cpu",
}

export interface ChatMessage {
  role: "user" | "assistant"
  content: string
  timestamp: string
}

export interface AgentWithStats {
  id: string
  name: string
  slug: AgentSlug
  description: string | null
  avatarUrl: string | null
  status: AgentStatus
  xp: number
  level: number
  createdAt: string
  _count: {
    tasks: number
    conversations: number
  }
}

export const XP_PER_LEVEL = 100
export const MAX_LEVEL = 50

export const XP_REWARDS = {
  interaction: 10,
  task_completed: 25,
  task_created: 5,
  cron_run: 15,
} as const

// --- Agent Personality System ---

export interface AgentPersonality {
  tagline: string
  characterName: string
  colorSecondary: string
  colorMuted: string
  gradientFrom: string
  gradientTo: string
  ranks: string[]
  statusLabels: Record<AgentStatus, string>
  chatEmptyStateText: string
  chatPlaceholder: string
  bgPatternClass: string
}

export const AGENT_PERSONALITIES: Record<AgentSlug, AgentPersonality> = {
  scholar: {
    tagline: "Keeper of Ancient Knowledge",
    characterName: "The Archivist",
    colorSecondary: "#8B6914",
    colorMuted: "#1a1810",
    gradientFrom: "#00C2FF",
    gradientTo: "#8B6914",
    ranks: ["Initiate", "Scribe", "Scholar", "Lorekeeper", "Sage", "Archmage"],
    statusLabels: {
      idle: "Studying",
      working: "Researching",
      alert: "Eureka!",
      error: "Ink Spilled",
    },
    chatEmptyStateText: "Unroll a scroll... ask the Archivist",
    chatPlaceholder: "Inscribe your query...",
    bgPatternClass: "pattern-scholar",
  },
  trader: {
    tagline: "Master of the Markets",
    characterName: "The Bull",
    colorSecondary: "#FF4444",
    colorMuted: "#101a14",
    gradientFrom: "#00D68F",
    gradientTo: "#FF4444",
    ranks: ["Intern", "Analyst", "Broker", "Portfolio Mgr", "Wall Street Wolf", "Market Oracle"],
    statusLabels: {
      idle: "Markets Closed",
      working: "Trading",
      alert: "Price Alert!",
      error: "Flash Crash",
    },
    chatEmptyStateText: "The markets never sleep... what's your play?",
    chatPlaceholder: "What's the move, chief?",
    bgPatternClass: "pattern-trader",
  },
  operator: {
    tagline: "The System Behind the System",
    characterName: "The Mainframe",
    colorSecondary: "#FF6600",
    colorMuted: "#0f1a10",
    gradientFrom: "#FFB800",
    gradientTo: "#FF6600",
    ranks: ["Script Kiddie", "Sysadmin", "DevOps", "Architect", "Root Access", "Singularity"],
    statusLabels: {
      idle: "Standby",
      working: "Executing",
      alert: "CRITICAL",
      error: "Kernel Panic",
    },
    chatEmptyStateText: "Terminal ready. Awaiting input...",
    chatPlaceholder: "> enter command...",
    bgPatternClass: "pattern-operator",
  },
}

export function getRankTitle(slug: AgentSlug, level: number): string {
  const ranks = AGENT_PERSONALITIES[slug].ranks
  const index = Math.min(Math.floor((level - 1) / 10), ranks.length - 1)
  return ranks[index]
}
