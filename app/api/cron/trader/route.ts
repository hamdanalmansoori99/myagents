import { NextRequest, NextResponse } from "next/server"
import { generateResponse } from "@/lib/claude"
import { prisma } from "@/lib/prisma"
import {
  getAgentBySlug,
  updateAgentStatus,
  createTask,
  createLog,
  getOrCreateConversation,
  appendMessage,
} from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS, type ChatMessage } from "@/lib/types"

// MOCK DATA - PHASE 1: Replace with Yahoo Finance / CoinGecko APIs
function getMockMarketData() {
  const jitter = (base: number, pct: number) =>
    +(base * (1 + (Math.random() - 0.5) * 2 * pct)).toFixed(2)

  return {
    stocks: [
      { symbol: "AAPL", price: jitter(178.5, 0.02), change: +(Math.random() * 4 - 2).toFixed(2) },
      { symbol: "GOOGL", price: jitter(141.2, 0.02), change: +(Math.random() * 4 - 2).toFixed(2) },
      { symbol: "TSLA", price: jitter(245.8, 0.03), change: +(Math.random() * 6 - 3).toFixed(2) },
    ],
    crypto: [
      { symbol: "BTC", price: jitter(67500, 0.03), change: +(Math.random() * 6 - 3).toFixed(2) },
      { symbol: "ETH", price: jitter(3450, 0.03), change: +(Math.random() * 6 - 3).toFixed(2) },
    ],
    portfolio: {
      cash: 7500,
      positions: [
        { symbol: "AAPL", shares: 10, avgCost: 172.0 },
        { symbol: "BTC", shares: 0.05, avgCost: 62000 },
      ],
    },
  }
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const agent = await getAgentBySlug("trader")
    if (!agent) {
      return NextResponse.json({ error: "Trader agent not found" }, { status: 500 })
    }

    await updateAgentStatus(agent.id, "working")

    const marketData = getMockMarketData()
    const prompt = `Here is the current market data and portfolio status:\n\n${JSON.stringify(marketData, null, 2)}\n\nProvide a market analysis including:\n1. Key price movements and trends\n2. Portfolio P&L summary\n3. Any recommended paper trades\n4. Risk alerts if any positions are down significantly`

    const analysis = await generateResponse(agent.systemPrompt, prompt)

    // Save as conversation message
    const conversation = await getOrCreateConversation(agent.id)
    const msg: ChatMessage = {
      role: "assistant",
      content: analysis,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, msg)

    // Update portfolio data in UserSettings
    const settings = await prisma.userSettings.findFirst()
    if (settings) {
      const prefs = (settings.preferences as any) || {}
      prefs.portfolio = marketData.portfolio
      prefs.lastMarketScan = new Date().toISOString()
      await prisma.userSettings.update({
        where: { id: settings.id },
        data: { preferences: prefs },
      })
    }

    // Create a task for the analysis
    await createTask(agent.id, {
      title: `Market Scan — ${new Date().toLocaleDateString()}`,
      description: "Automated market analysis from scheduled scan",
    })

    await awardXP(agent.id, XP_REWARDS.cron_run, "scheduled_market_scan")
    await createLog(agent.id, "cron_trader", {
      stocksScanned: marketData.stocks.length,
      cryptoScanned: marketData.crypto.length,
    })
    await updateAgentStatus(agent.id, "idle")

    return NextResponse.json({ success: true, analysis })
  } catch (error) {
    console.error("Trader cron error:", error)
    const agent = await getAgentBySlug("trader")
    if (agent) await updateAgentStatus(agent.id, "idle")
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 })
  }
}
