import { NextRequest, NextResponse } from "next/server"
import { getPortfolioSummary, executeBuy, executeSell } from "@/lib/paper-trading"
import { detectAssetType } from "@/lib/market-data"
import { awardXP } from "@/lib/gamification"
import { getAgentBySlug, createLog } from "@/lib/agents"
import { XP_REWARDS } from "@/lib/types"

// GET: Fetch portfolio summary
export async function GET() {
  try {
    const portfolio = await getPortfolioSummary()
    return NextResponse.json(portfolio)
  } catch (error) {
    console.error("Portfolio fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch portfolio" }, { status: 500 })
  }
}

// POST: Execute a trade
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, symbol, shares } = body as {
      action: "buy" | "sell"
      symbol: string
      shares: number
    }

    if (!action || !symbol || !shares || shares <= 0) {
      return NextResponse.json(
        { error: "Invalid trade. Provide action (buy/sell), symbol, and shares > 0." },
        { status: 400 }
      )
    }

    if (action !== "buy" && action !== "sell") {
      return NextResponse.json(
        { error: "Action must be 'buy' or 'sell'." },
        { status: 400 }
      )
    }

    const assetType = detectAssetType(symbol)

    let result
    if (action === "buy") {
      result = await executeBuy(symbol, assetType, shares)
    } else {
      result = await executeSell(symbol, shares)
    }

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    // Award XP for trade
    const agent = await getAgentBySlug("trader")
    if (agent) {
      await awardXP(agent.id, XP_REWARDS.task_completed, `paper_trade_${action}`)
      await createLog(agent.id, `trade_${action}`, {
        symbol: symbol.toUpperCase(),
        shares,
        price: result.trade?.price,
        total: result.trade?.total,
      })
    }

    // Return updated portfolio with the trade
    const portfolio = await getPortfolioSummary()
    return NextResponse.json({ trade: result.trade, portfolio })
  } catch (error) {
    console.error("Trade execution error:", error)
    return NextResponse.json({ error: "Trade failed. Try again." }, { status: 500 })
  }
}
