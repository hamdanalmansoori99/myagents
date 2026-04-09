import { NextResponse } from "next/server"
import { runLearningCycle, getLearningInsights } from "@/lib/trade-learner"
import { prisma } from "@/lib/prisma"

// GET: Fetch learning insights, lessons, and outcomes
export async function GET() {
  try {
    const [insights, lessons, outcomes, configs] = await Promise.all([
      getLearningInsights(),
      prisma.strategyLesson.findMany({
        where: { isActive: true },
        orderBy: { confidence: "desc" },
      }),
      prisma.tradeOutcome.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.adaptiveConfig.findMany(),
    ])

    // Compute summary stats
    const totalTrades = outcomes.length
    const with1d = outcomes.filter((o) => o.return1d !== null)
    const with7d = outcomes.filter((o) => o.return7d !== null)
    const wins1d = with1d.filter((o) => o.win1d === true).length
    const wins7d = with7d.filter((o) => o.win7d === true).length

    return NextResponse.json({
      insights,
      lessons,
      outcomes,
      configs,
      stats: {
        totalTrades,
        evaluated1d: with1d.length,
        evaluated7d: with7d.length,
        winRate1d: with1d.length > 0 ? Math.round((wins1d / with1d.length) * 100) : null,
        winRate7d: with7d.length > 0 ? Math.round((wins7d / with7d.length) * 100) : null,
        avgReturn1d: with1d.length > 0
          ? Math.round((with1d.reduce((sum, o) => sum + (o.return1d ?? 0), 0) / with1d.length) * 100) / 100
          : null,
      },
    })
  } catch (error) {
    console.error("Learning fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch learning data" }, { status: 500 })
  }
}

// POST: Trigger a learning cycle
export async function POST() {
  try {
    const result = await runLearningCycle()
    return NextResponse.json(result)
  } catch (error) {
    console.error("Learning cycle error:", error)
    return NextResponse.json({ error: "Learning cycle failed" }, { status: 500 })
  }
}
