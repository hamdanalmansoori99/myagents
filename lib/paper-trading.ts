import { prisma } from "@/lib/prisma"
import { isHalal } from "@/lib/halal-filter"
import { fetchQuote, fetchBatchQuotes } from "@/lib/market-data"
import type { AssetType, TraderPortfolio, TraderPosition, TraderTrade } from "@/lib/types"

const STARTING_CASH = 100_000

// ---------- Portfolio management ----------

export async function getOrCreatePortfolio() {
  let portfolio = await prisma.portfolio.findUnique({
    where: { userId: "default" },
    include: { positions: true },
  })

  if (!portfolio) {
    portfolio = await prisma.portfolio.create({
      data: { userId: "default", cash: STARTING_CASH, totalValue: STARTING_CASH },
      include: { positions: true },
    })
  }

  return portfolio
}

export async function getPortfolioSummary(): Promise<TraderPortfolio> {
  const portfolio = await getOrCreatePortfolio()

  const positions: TraderPosition[] = portfolio.positions.map((p) => {
    const marketValue = p.shares * p.currentPrice
    const costBasis = p.shares * p.avgCost
    const unrealizedPnl = marketValue - costBasis
    const unrealizedPnlPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0

    return {
      id: p.id,
      symbol: p.symbol,
      assetType: p.assetType as AssetType,
      shares: p.shares,
      avgCost: p.avgCost,
      currentPrice: p.currentPrice,
      marketValue,
      unrealizedPnl,
      unrealizedPnlPct,
    }
  })

  const positionsValue = positions.reduce((sum, p) => sum + p.marketValue, 0)
  const totalValue = portfolio.cash + positionsValue
  const totalPnl = totalValue - STARTING_CASH
  const totalPnlPct = (totalPnl / STARTING_CASH) * 100

  // Day P&L from position change24h (approximation)
  const dayPnl = positions.reduce((sum, p) => {
    // We don't have exact day change per position, so estimate from unrealized
    return sum
  }, 0)

  return {
    cash: portfolio.cash,
    totalValue,
    positions,
    dayPnl,
    totalPnl,
    totalPnlPct,
  }
}

// ---------- Trade execution ----------

export async function executeBuy(
  symbol: string,
  assetType: AssetType,
  shares: number
): Promise<{ success: boolean; trade?: TraderTrade; error?: string }> {
  const upper = symbol.toUpperCase()

  // 1. Halal check
  const halalCheck = isHalal(upper, assetType)
  if (!halalCheck.halal) {
    return { success: false, error: `Cannot trade ${upper}: ${halalCheck.reason}` }
  }

  // 2. Fetch current price
  const quote = await fetchQuote(upper, assetType)
  if (!quote || quote.price <= 0) {
    return { success: false, error: `Could not fetch price for ${upper}. Try again.` }
  }

  const price = quote.price
  const totalCost = shares * price

  // 3. Get portfolio
  const portfolio = await getOrCreatePortfolio()

  // 4. Check cash
  if (portfolio.cash < totalCost) {
    return {
      success: false,
      error: `Insufficient funds. Need $${totalCost.toFixed(2)} but only have $${portfolio.cash.toFixed(2)}.`,
    }
  }

  // 5. Execute atomically
  const existingPosition = portfolio.positions.find((p) => p.symbol === upper)

  if (existingPosition) {
    // Update existing position: weighted average cost
    const newTotalShares = existingPosition.shares + shares
    const newAvgCost =
      (existingPosition.shares * existingPosition.avgCost + shares * price) / newTotalShares

    const [trade] = await prisma.$transaction([
      prisma.trade.create({
        data: {
          portfolioId: portfolio.id,
          symbol: upper,
          assetType,
          side: "buy",
          shares,
          price,
          total: totalCost,
        },
      }),
      prisma.position.update({
        where: { id: existingPosition.id },
        data: {
          shares: newTotalShares,
          avgCost: newAvgCost,
          currentPrice: price,
        },
      }),
      prisma.portfolio.update({
        where: { id: portfolio.id },
        data: {
          cash: { decrement: totalCost },
          totalValue: portfolio.cash - totalCost + (newTotalShares * price) +
            portfolio.positions
              .filter((p) => p.id !== existingPosition.id)
              .reduce((sum, p) => sum + p.shares * p.currentPrice, 0),
        },
      }),
    ])

    return {
      success: true,
      trade: formatTrade(trade),
    }
  } else {
    // Create new position
    const [trade] = await prisma.$transaction([
      prisma.trade.create({
        data: {
          portfolioId: portfolio.id,
          symbol: upper,
          assetType,
          side: "buy",
          shares,
          price,
          total: totalCost,
        },
      }),
      prisma.position.create({
        data: {
          portfolioId: portfolio.id,
          symbol: upper,
          assetType,
          shares,
          avgCost: price,
          currentPrice: price,
        },
      }),
      prisma.portfolio.update({
        where: { id: portfolio.id },
        data: {
          cash: { decrement: totalCost },
          totalValue: portfolio.cash - totalCost + (shares * price) +
            portfolio.positions.reduce((sum, p) => sum + p.shares * p.currentPrice, 0),
        },
      }),
    ])

    return {
      success: true,
      trade: formatTrade(trade),
    }
  }
}

export async function executeSell(
  symbol: string,
  shares: number
): Promise<{ success: boolean; trade?: TraderTrade; error?: string }> {
  const upper = symbol.toUpperCase()

  // 1. Get portfolio and find position
  const portfolio = await getOrCreatePortfolio()
  const position = portfolio.positions.find((p) => p.symbol === upper)

  if (!position) {
    return { success: false, error: `No position found for ${upper}.` }
  }

  if (position.shares < shares) {
    return {
      success: false,
      error: `Insufficient shares. Have ${position.shares} but trying to sell ${shares}.`,
    }
  }

  // 2. Fetch current price
  const quote = await fetchQuote(upper, position.assetType as AssetType)
  if (!quote || quote.price <= 0) {
    return { success: false, error: `Could not fetch price for ${upper}. Try again.` }
  }

  const price = quote.price
  const proceeds = shares * price
  const realizedPnl = (price - position.avgCost) * shares
  const isFullSell = Math.abs(position.shares - shares) < 0.00000001

  if (isFullSell) {
    // Delete position entirely
    const [trade] = await prisma.$transaction([
      prisma.trade.create({
        data: {
          portfolioId: portfolio.id,
          symbol: upper,
          assetType: position.assetType,
          side: "sell",
          shares,
          price,
          total: proceeds,
          realizedPnl,
        },
      }),
      prisma.position.delete({ where: { id: position.id } }),
      prisma.portfolio.update({
        where: { id: portfolio.id },
        data: {
          cash: { increment: proceeds },
          totalValue: portfolio.cash + proceeds +
            portfolio.positions
              .filter((p) => p.id !== position.id)
              .reduce((sum, p) => sum + p.shares * p.currentPrice, 0),
        },
      }),
    ])

    return { success: true, trade: formatTrade(trade) }
  } else {
    // Partial sell — avgCost stays the same
    const remainingShares = position.shares - shares

    const [trade] = await prisma.$transaction([
      prisma.trade.create({
        data: {
          portfolioId: portfolio.id,
          symbol: upper,
          assetType: position.assetType,
          side: "sell",
          shares,
          price,
          total: proceeds,
          realizedPnl,
        },
      }),
      prisma.position.update({
        where: { id: position.id },
        data: {
          shares: remainingShares,
          currentPrice: price,
        },
      }),
      prisma.portfolio.update({
        where: { id: portfolio.id },
        data: {
          cash: { increment: proceeds },
          totalValue: portfolio.cash + proceeds + (remainingShares * price) +
            portfolio.positions
              .filter((p) => p.id !== position.id)
              .reduce((sum, p) => sum + p.shares * p.currentPrice, 0),
        },
      }),
    ])

    return { success: true, trade: formatTrade(trade) }
  }
}

// ---------- Trade history ----------

export async function getTradeHistory(limit = 50): Promise<TraderTrade[]> {
  const portfolio = await getOrCreatePortfolio()
  const trades = await prisma.trade.findMany({
    where: { portfolioId: portfolio.id },
    orderBy: { executedAt: "desc" },
    take: limit,
  })
  return trades.map(formatTrade)
}

// ---------- Portfolio value refresh (for cron) ----------

export async function refreshPortfolioValue(): Promise<void> {
  const portfolio = await getOrCreatePortfolio()
  if (portfolio.positions.length === 0) return

  // Fetch all position prices
  const quotes = await fetchBatchQuotes(
    portfolio.positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType as AssetType }))
  )

  const priceMap = new Map(quotes.map((q) => [q.symbol, q.price]))

  // Update each position's currentPrice
  let positionsValue = 0
  for (const pos of portfolio.positions) {
    const newPrice = priceMap.get(pos.symbol) ?? pos.currentPrice
    positionsValue += pos.shares * newPrice

    await prisma.position.update({
      where: { id: pos.id },
      data: { currentPrice: newPrice },
    })
  }

  // Update portfolio totalValue
  await prisma.portfolio.update({
    where: { id: portfolio.id },
    data: { totalValue: portfolio.cash + positionsValue },
  })
}

// ---------- Helpers ----------

function formatTrade(trade: {
  id: string
  symbol: string
  assetType: string
  side: string
  shares: number
  price: number
  total: number
  realizedPnl: number | null
  reasoning?: string | null
  isAuto?: boolean
  executedAt: Date
}): TraderTrade & { reasoning?: string | null; isAuto?: boolean } {
  return {
    id: trade.id,
    symbol: trade.symbol,
    assetType: trade.assetType as AssetType,
    side: trade.side as "buy" | "sell",
    shares: trade.shares,
    price: trade.price,
    total: trade.total,
    realizedPnl: trade.realizedPnl,
    reasoning: trade.reasoning ?? null,
    isAuto: trade.isAuto ?? false,
    executedAt: trade.executedAt.toISOString(),
  }
}
