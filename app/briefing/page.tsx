import { prisma } from "@/lib/prisma"
import { getRecentLogs } from "@/lib/agents"
import DailyBriefing from "@/components/DailyBriefing"
import type { AgentSlug } from "@/lib/types"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Daily Briefing | AgentHub",
}

export default async function BriefingPage() {
  const agents = await prisma.agent.findMany({
    include: {
      _count: { select: { tasks: true } },
      tasks: {
        where: { status: "completed" },
        select: { id: true },
      },
    },
    orderBy: { createdAt: "asc" },
  })

  const agentSummaries = await Promise.all(
    agents.map(async (agent) => {
      const logs = await getRecentLogs(agent.id, 5)
      return {
        slug: agent.slug as AgentSlug,
        name: agent.name,
        status: agent.status,
        xp: agent.xp,
        level: agent.level,
        recentLogs: logs.map((l) => ({
          action: l.action,
          createdAt: l.createdAt.toISOString(),
          details: l.details,
        })),
        taskCount: agent._count.tasks,
        completedTasks: agent.tasks.length,
      }
    })
  )

  const totalXP = agents.reduce((sum, a) => sum + a.xp, 0)
  const totalCompleted = agentSummaries.reduce((sum, a) => sum + a.completedTasks, 0)

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">Daily Briefing</h1>
        <div className="flex items-center gap-4 text-sm text-white/40">
          <span>{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
          <span className="text-white/10">|</span>
          <span>{totalXP} total XP</span>
          <span className="text-white/10">|</span>
          <span>{totalCompleted} tasks completed</span>
        </div>
      </div>

      <DailyBriefing agentSummaries={agentSummaries} />
    </div>
  )
}
