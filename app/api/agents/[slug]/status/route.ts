import { NextRequest, NextResponse } from "next/server"
import { getAgentBySlug, getRecentLogs } from "@/lib/agents"
import { getXPProgress } from "@/lib/gamification"

export async function GET(
  _request: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const agent = await getAgentBySlug(params.slug)
    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    const recentLogs = await getRecentLogs(agent.id, 10)
    const xpProgress = getXPProgress(agent.xp)

    return NextResponse.json({
      status: agent.status,
      xp: agent.xp,
      level: agent.level,
      xpProgress,
      recentLogs,
    })
  } catch (error) {
    console.error("Failed to fetch status:", error)
    return NextResponse.json(
      { error: "Failed to fetch status" },
      { status: 500 }
    )
  }
}
