import { prisma } from "@/lib/prisma"
import AgentCard from "@/components/AgentCard"

export const dynamic = "force-dynamic"

export default async function Home() {
  const agents = await prisma.agent.findMany({
    include: {
      _count: { select: { tasks: true, conversations: true } },
    },
    orderBy: { createdAt: "asc" },
  })

  const totalXP = agents.reduce((sum, a) => sum + a.xp, 0)
  const totalTasks = agents.reduce((sum, a) => sum + a._count.tasks, 0)
  const totalLevel = agents.reduce((sum, a) => sum + a.level, 0)

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pattern-hq-grid min-h-[calc(100vh-64px)]">
      {/* HQ Header */}
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold mb-2">
          <span className="bg-gradient-to-r from-[#00C2FF] via-[#00D68F] to-[#FFB800] bg-clip-text text-transparent">
            Agent HQ
          </span>
        </h1>
        <p className="text-sm text-white/30 mb-4">Command Center</p>

        {/* Stats bar */}
        <div className="inline-flex items-center gap-6 px-6 py-2.5 rounded-full bg-white/[0.03] border border-white/5">
          <div className="text-center">
            <p className="text-lg font-bold text-white">{agents.length}</p>
            <p className="text-[10px] text-white/30 uppercase">Agents</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-center">
            <p className="text-lg font-bold text-[#00D68F]">{totalLevel}</p>
            <p className="text-[10px] text-white/30 uppercase">Combined Lvl</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-center">
            <p className="text-lg font-bold text-[#FFB800]">{totalXP}</p>
            <p className="text-[10px] text-white/30 uppercase">Total XP</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-center">
            <p className="text-lg font-bold text-[#00C2FF]">{totalTasks}</p>
            <p className="text-[10px] text-white/30 uppercase">Tasks</p>
          </div>
        </div>
      </div>

      {/* Agent Grid */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {agents.map((agent) => (
          <AgentCard key={agent.id} agent={agent} />
        ))}
      </div>

      {agents.length === 0 && (
        <div className="text-center py-20 text-white/20">
          <p className="text-lg">No agents found</p>
          <p className="text-sm mt-1">Run the seed script to set up your agents</p>
        </div>
      )}
    </div>
  )
}
