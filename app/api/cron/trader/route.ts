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
import { fetchBatchQuotes, detectAssetType } from "@/lib/market-data"
import { refreshPortfolioValue, getPortfolioSummary } from "@/lib/paper-trading"
import { runFullMarketScan, runQuickCryptoScan } from "@/lib/market-intelligence"
import { runAutoTrader } from "@/lib/auto-trader"
import { runLearningCycle } from "@/lib/trade-learner"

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

    // 1. Get watchlist + open positions symbols
    const settings = await prisma.userSettings.findFirst()
    const watchlist = (settings?.watchlist ?? []) as string[]

    const portfolio = await getPortfolioSummary()
    const positionSymbols = portfolio.positions.map((p) => p.symbol)

    // Merge unique symbols
    const allSymbols = [...new Set([...watchlist, ...positionSymbols])]
      .map((s) => ({ symbol: s.toUpperCase(), assetType: detectAssetType(s) }))

    // 2. Fetch real prices for all symbols
    const quotes = await fetchBatchQuotes(allSymbols)

    // 3. Update portfolio positions with fresh prices
    await refreshPortfolioValue()
    const updatedPortfolio = await getPortfolioSummary()

    // 4. Check alerts
    const triggeredAlerts: string[] = []
    const activeAlerts = await prisma.traderAlert.findMany({ where: { triggered: false } })
    for (const alert of activeAlerts) {
      const quote = quotes.find((q) => q.symbol === alert.symbol)
      if (!quote) continue

      const triggered =
        (alert.condition === "above" && quote.price >= alert.targetPrice) ||
        (alert.condition === "below" && quote.price <= alert.targetPrice)

      if (triggered) {
        await prisma.traderAlert.update({
          where: { id: alert.id },
          data: { triggered: true, triggeredAt: new Date() },
        })
        triggeredAlerts.push(
          `${alert.symbol} is now ${alert.condition} $${alert.targetPrice} (current: $${quote.price})`
        )
      }
    }

    // 4b. Run market intelligence scan (crypto is fast, stocks need Finnhub key)
    let scanResult = { stocksScanned: 0, cryptosScanned: 0, topOpportunities: [] as any[] }
    try {
      if (process.env.FINNHUB_API_KEY) {
        scanResult = await runFullMarketScan()
      } else {
        const cryptoCount = await runQuickCryptoScan()
        scanResult.cryptosScanned = cryptoCount
        const topOps = await prisma.marketIntel.findMany({ orderBy: { score: "desc" }, take: 10, select: { symbol: true, score: true, signal: true, tags: true } })
        scanResult.topOpportunities = topOps
      }
    } catch (err) {
      console.error("Market intelligence scan error:", err)
    }

    // 4c. Run auto-trader to execute trades based on intelligence
    let autoTradeResult = { tradesExecuted: [] as any[], skipped: [] as any[], summary: "Skipped" }
    try {
      autoTradeResult = await runAutoTrader()
      if (autoTradeResult.tradesExecuted.length > 0) {
        await createLog(agent.id, "auto_trade", {
          trades: autoTradeResult.tradesExecuted.length,
          summary: autoTradeResult.summary,
        })
      }
    } catch (err) {
      console.error("Auto-trader error in cron:", err)
    }

    // 4d. Run learning cycle — evaluate past trades, learn patterns, adapt config
    let learningResult = { newOutcomes: 0, evaluated: 0, lessons: 0, configChanges: [] as string[] }
    try {
      learningResult = await runLearningCycle()
    } catch (err) {
      console.error("Learning cycle error in cron:", err)
    }

    // Re-fetch portfolio after auto-trades
    const postTradePortfolio = await getPortfolioSummary()

    // 5. Build analysis prompt with real data
    const watchlistData = quotes
      .filter((q) => watchlist.includes(q.symbol))
      .map((q) => ({
        symbol: q.symbol,
        type: q.assetType,
        price: q.price,
        change24h: q.changePercent24h ? `${q.changePercent24h.toFixed(2)}%` : "n/a",
      }))

    const positionsData = updatedPortfolio.positions.map((p) => ({
      symbol: p.symbol,
      type: p.assetType,
      shares: p.shares,
      avgCost: p.avgCost,
      currentPrice: p.currentPrice,
      unrealizedPnl: p.unrealizedPnl.toFixed(2),
      pnlPct: p.unrealizedPnlPct.toFixed(2) + "%",
    }))

    let prompt = `Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.\n\n`
    prompt += `## Portfolio Summary\n`
    prompt += `Cash: $${updatedPortfolio.cash.toFixed(2)}\n`
    prompt += `Total Value: $${updatedPortfolio.totalValue.toFixed(2)}\n`
    prompt += `Total P&L: $${updatedPortfolio.totalPnl.toFixed(2)} (${updatedPortfolio.totalPnlPct.toFixed(2)}%)\n\n`

    if (positionsData.length > 0) {
      prompt += `## Open Positions\n${JSON.stringify(positionsData, null, 2)}\n\n`
    }

    prompt += `## Watchlist Prices\n${JSON.stringify(watchlistData, null, 2)}\n\n`

    if (triggeredAlerts.length > 0) {
      prompt += `## TRIGGERED ALERTS\n${triggeredAlerts.map((a) => `- ${a}`).join("\n")}\n\n`
    }

    if (scanResult.topOpportunities.length > 0) {
      prompt += `## Market Intelligence — Top Opportunities\n`
      for (const op of scanResult.topOpportunities) {
        prompt += `- ${op.symbol}: Score ${op.score}/100 | Signal: ${op.signal} | Tags: ${op.tags}\n`
      }
      prompt += `\n`
    }

    prompt += `Market scan: ${scanResult.stocksScanned} stocks + ${scanResult.cryptosScanned} cryptos analyzed.\n\n`

    if (autoTradeResult.tradesExecuted.length > 0) {
      prompt += `## Auto-Trades Executed This Cycle\n`
      for (const t of autoTradeResult.tradesExecuted) {
        prompt += `- ${t.action.toUpperCase()} ${t.shares} ${t.symbol} @ $${t.price.toFixed(2)} (score: ${t.score}, signal: ${t.signal})\n`
        prompt += `  Reasoning: ${t.reasoning}\n`
      }
      prompt += `\n`
    }

    // Use post-trade portfolio in prompt
    prompt += `## Post-Trade Portfolio\n`
    prompt += `Cash: $${postTradePortfolio.cash.toFixed(2)}\n`
    prompt += `Total Value: $${postTradePortfolio.totalValue.toFixed(2)}\n`
    prompt += `Total P&L: $${postTradePortfolio.totalPnl.toFixed(2)} (${postTradePortfolio.totalPnlPct.toFixed(2)}%)\n`
    prompt += `Positions: ${postTradePortfolio.positions.length}\n\n`

    if (learningResult.lessons > 0 || learningResult.evaluated > 0) {
      prompt += `## Learning Engine Update\n`
      prompt += `Outcomes evaluated: ${learningResult.evaluated}. Lessons generated: ${learningResult.lessons}.\n`
      if (learningResult.configChanges.length > 0) {
        prompt += `Config adaptations: ${learningResult.configChanges.join("; ")}\n`
      }
      prompt += `\n`
    }

    prompt += `Provide a comprehensive market briefing:\n`
    prompt += `1. **Market Pulse**: What's happening in the market today? Key moves.\n`
    prompt += `2. **Portfolio Review**: P&L breakdown, any positions to worry about?\n`
    prompt += `3. **Top Opportunities**: Based on intelligence scores, what should we BUY and why?\n`
    prompt += `4. **Dip Alerts**: Any halal stocks near 52-week lows that look like buying opportunities?\n`
    prompt += `5. **Risk Management**: Position sizing, stop losses, portfolio balance.\n`
    prompt += `6. **Action Items**: Specific trades to execute today with conviction levels.\n`
    if (triggeredAlerts.length > 0) {
      prompt += `7. **Triggered Alerts**: Actions to take immediately.\n`
    }

    const analysis = await generateResponse(agent.systemPrompt, prompt)

    // 6. Save as conversation message
    const conversation = await getOrCreateConversation(agent.id)
    const msg: ChatMessage = {
      role: "assistant",
      content: analysis,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, msg)

    // 7. Create task + award XP + log
    await createTask(agent.id, {
      title: `Market Scan — ${new Date().toLocaleDateString()}`,
      description: `Scanned ${quotes.length} symbols. Portfolio: $${updatedPortfolio.totalValue.toFixed(2)}`,
    })

    await awardXP(agent.id, XP_REWARDS.cron_run, "scheduled_market_scan")
    await createLog(agent.id, "cron_trader", {
      symbolsScanned: quotes.length,
      portfolioValue: updatedPortfolio.totalValue,
      totalPnl: updatedPortfolio.totalPnl,
      alertsTriggered: triggeredAlerts.length,
    })
    await updateAgentStatus(agent.id, "idle")

    return NextResponse.json({
      success: true,
      symbolsScanned: quotes.length,
      portfolioValue: updatedPortfolio.totalValue,
      alertsTriggered: triggeredAlerts.length,
    })
  } catch (error) {
    console.error("Trader cron error:", error)
    const agent = await getAgentBySlug("trader")
    if (agent) await updateAgentStatus(agent.id, "idle")
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 })
  }
}
