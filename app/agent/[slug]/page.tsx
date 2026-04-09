import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getRecentLogs } from "@/lib/agents"
import ChatInterface from "@/components/ChatInterface"
import TaskList from "@/components/TaskList"
import XPBar from "@/components/XPBar"
import StatusBadge from "@/components/StatusBadge"
import ScholarDashboard from "@/components/scholar/ScholarDashboard"
import TraderDashboard from "@/components/trader/TraderDashboard"
import {
  AGENT_COLORS,
  AGENT_PERSONALITIES,
  getRankTitle,
  type AgentSlug,
  type AgentStatus,
} from "@/lib/types"
import { AGENT_CHARACTERS } from "@/components/agents"
import { Clock } from "lucide-react"
import { formatRelativeTime } from "@/lib/utils"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const agent = await prisma.agent.findUnique({ where: { slug: params.slug } })
  if (!agent) return { title: "Not Found | AgentHub" }
  return { title: `${agent.name} | AgentHub` }
}

export default async function AgentPage({
  params,
}: {
  params: { slug: string }
}) {
  const agent = await prisma.agent.findUnique({
    where: { slug: params.slug },
  })

  if (!agent) notFound()

  const slug = agent.slug as AgentSlug
  const color = AGENT_COLORS[slug] || "#ffffff"
  const personality = AGENT_PERSONALITIES[slug]
  const Character = AGENT_CHARACTERS[slug]
  const rank = getRankTitle(slug, agent.level)

  // Load initial conversation messages
  const conversation = await prisma.conversation.findFirst({
    where: { agentId: agent.id },
    orderBy: { updatedAt: "desc" },
  })
  const messages = conversation
    ? (conversation.messages as unknown as { role: "user" | "assistant"; content: string }[])
    : []

  // Load recent logs
  const logs = await getRecentLogs(agent.id, 10)

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Agent Header */}
      <div className="flex items-center gap-5 mb-6">
        <div className="relative">
          <Character variant="profile" />
          <div
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
            style={{
              backgroundColor: `${color}20`,
              color,
              border: `1px solid ${color}40`,
            }}
          >
            {rank}
          </div>
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white">{agent.name}</h1>
            <StatusBadge status={agent.status as AgentStatus} slug={slug} color={color} />
          </div>
          <p
            className="text-xs italic mt-0.5"
            style={{ color: `${color}80` }}
          >
            {personality.tagline}
          </p>
          {agent.description && (
            <p className="text-sm text-white/40 mt-1">{agent.description}</p>
          )}
        </div>
        <div className="hidden sm:block w-48">
          <XPBar xp={agent.xp} level={agent.level} color={color} slug={slug} />
        </div>
      </div>

      {slug === "scholar" ? (
        /* Scholar: Tabbed dashboard (Chat + Homework + Materials + Briefing) */
        <div className="flex flex-col lg:flex-row gap-4">
          <div
            className="lg:w-[65%] glass-card overflow-hidden"
            style={{ borderTopColor: color, borderTopWidth: "2px" }}
          >
            <ScholarDashboard
              slug={slug}
              initialMessages={messages.slice(-20)}
            />
          </div>
          <div className="lg:w-[35%] space-y-4">
            <div className="sm:hidden glass-card p-4">
              <XPBar xp={agent.xp} level={agent.level} color={color} slug={slug} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <TaskList slug={agent.slug} agentColor={color} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <h3 className="text-sm font-medium text-white/70 mb-3">
                Recent Activity
              </h3>
              {logs.length === 0 ? (
                <p className="text-xs text-white/20 text-center py-4">
                  No activity yet
                </p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 text-xs">
                      <Clock className="w-3 h-3 text-white/20 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-white/50">{log.action}</span>
                        <span className="text-white/20 ml-2">
                          {formatRelativeTime(log.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : slug === "trader" ? (
        /* Trader: Tabbed dashboard (Chat + Portfolio + Watchlist + Market) */
        <div className="flex flex-col lg:flex-row gap-4">
          <div
            className="lg:w-[65%] glass-card overflow-hidden"
            style={{ borderTopColor: color, borderTopWidth: "2px" }}
          >
            <TraderDashboard
              slug={slug}
              initialMessages={messages.slice(-20)}
            />
          </div>
          <div className="lg:w-[35%] space-y-4">
            <div className="sm:hidden glass-card p-4">
              <XPBar xp={agent.xp} level={agent.level} color={color} slug={slug} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <TaskList slug={agent.slug} agentColor={color} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <h3 className="text-sm font-medium text-white/70 mb-3">
                Recent Activity
              </h3>
              {logs.length === 0 ? (
                <p className="text-xs text-white/20 text-center py-4">
                  No activity yet
                </p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 text-xs">
                      <Clock className="w-3 h-3 text-white/20 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-white/50">{log.action}</span>
                        <span className="text-white/20 ml-2">
                          {formatRelativeTime(log.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Operator: Standard two-column layout */
        <div className="flex flex-col lg:flex-row gap-4">
          <div
            className="lg:w-[60%] glass-card overflow-hidden"
            style={{
              height: "calc(100vh - 200px)",
              borderTopColor: color,
              borderTopWidth: "2px",
            }}
          >
            <ChatInterface
              slug={slug}
              initialMessages={messages.slice(-20)}
            />
          </div>
          <div className="lg:w-[40%] space-y-4">
            <div className="sm:hidden glass-card p-4">
              <XPBar xp={agent.xp} level={agent.level} color={color} slug={slug} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <TaskList slug={agent.slug} agentColor={color} />
            </div>
            <div
              className="glass-card p-4"
              style={{ borderTopColor: `${color}40`, borderTopWidth: "1px" }}
            >
              <h3 className="text-sm font-medium text-white/70 mb-3">
                Recent Activity
              </h3>
              {logs.length === 0 ? (
                <p className="text-xs text-white/20 text-center py-4">
                  No activity yet
                </p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 text-xs">
                      <Clock className="w-3 h-3 text-white/20 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-white/50">{log.action}</span>
                        <span className="text-white/20 ml-2">
                          {formatRelativeTime(log.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
