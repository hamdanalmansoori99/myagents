import { prisma } from "@/lib/prisma"
import { getLearningInsights } from "@/lib/trade-learner"
import type { AssetType } from "@/lib/types"

const MAX_CHARS = 6000

export async function buildTraderContext(): Promise<string> {
  // Read portfolio, positions, recent trades, watchlist, alerts in parallel
  const [portfolio, trades, settings, alerts] = await Promise.all([
    prisma.portfolio.findUnique({
      where: { userId: "default" },
      include: { positions: true },
    }),
    prisma.trade.findMany({
      orderBy: { executedAt: "desc" },
      take: 10,
    }),
    prisma.userSettings.findFirst(),
    prisma.traderAlert.findMany({
      where: { triggered: false },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ])

  // No portfolio yet = no context
  if (!portfolio) return ""

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  const totalPnl = portfolio.totalValue - 100_000
  const totalPnlPct = (totalPnl / 100_000) * 100
  const pnlSign = totalPnl >= 0 ? "+" : ""

  let ctx = `\n---TRADER CONTEXT (auto-injected)---\nToday: ${today}\n`

  // Portfolio summary
  ctx += `\nPORTFOLIO: $${portfolio.totalValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  ctx += ` | Cash: $${portfolio.cash.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  ctx += ` | P&L: ${pnlSign}$${totalPnl.toFixed(2)} (${pnlSign}${totalPnlPct.toFixed(2)}%)\n`

  // Positions
  if (portfolio.positions.length > 0) {
    ctx += `\nPOSITIONS (${portfolio.positions.length}):\n`
    for (const p of portfolio.positions) {
      const mv = p.shares * p.currentPrice
      const cost = p.shares * p.avgCost
      const pnl = mv - cost
      const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0
      const sign = pnl >= 0 ? "+" : ""
      const sharesStr = p.assetType === "crypto" ? p.shares.toFixed(6) : p.shares.toString()
      ctx += `- ${p.symbol} (${p.assetType}) | ${sharesStr} shares @ $${p.avgCost.toFixed(2)} avg`
      ctx += ` | Now: $${p.currentPrice.toFixed(2)} | ${sign}$${pnl.toFixed(2)} (${sign}${pnlPct.toFixed(1)}%)\n`
    }
  }

  // Recent trades
  if (trades.length > 0) {
    ctx += `\nRECENT TRADES (${trades.length}):\n`
    for (const t of trades) {
      const date = new Date(t.executedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
      const pnlStr = t.realizedPnl !== null ? ` | P&L: $${t.realizedPnl.toFixed(2)}` : ""
      ctx += `- ${t.side.toUpperCase()} ${t.shares} ${t.symbol} @ $${t.price.toFixed(2)} | ${date}${pnlStr}\n`
    }
  }

  // Watchlist with cached prices
  const watchlist = (settings?.watchlist ?? []) as string[]
  if (watchlist.length > 0) {
    const cachedPrices = await prisma.priceCache.findMany({
      where: { symbol: { in: watchlist.map((s) => s.toUpperCase()) } },
    })
    const priceMap = new Map(cachedPrices.map((p) => [p.symbol, p]))

    ctx += `\nWATCHLIST:\n`
    for (const sym of watchlist) {
      const upper = sym.toUpperCase()
      const cached = priceMap.get(upper)
      if (cached) {
        const changePct = cached.changePercent24h !== null ? `${cached.changePercent24h >= 0 ? "+" : ""}${cached.changePercent24h.toFixed(2)}%` : "n/a"
        ctx += `- ${upper}: $${cached.price.toFixed(2)} (${changePct})\n`
      } else {
        ctx += `- ${upper}: no price data\n`
      }
    }
  }

  // Active alerts
  if (alerts.length > 0) {
    ctx += `\nACTIVE ALERTS:\n`
    for (const a of alerts) {
      ctx += `- ${a.symbol} ${a.condition} $${a.targetPrice.toFixed(2)}\n`
    }
  }

  // Market intelligence — top opportunities from scans
  const topIntel = await prisma.marketIntel.findMany({
    orderBy: { score: "desc" },
    take: 8,
  })

  if (topIntel.length > 0) {
    ctx += `\nMARKET INTELLIGENCE (top scored opportunities):\n`
    for (const intel of topIntel) {
      const d = intel.data as any
      const recs = d.recommendations
      const recsStr = recs
        ? `Analysts: ${recs.strongBuy}SB/${recs.buy}B/${recs.hold}H/${recs.sell}S`
        : ""
      const metricsStr = d.metrics?.peRatio ? `P/E: ${d.metrics.peRatio.toFixed(1)}` : ""
      const pos52w = d.position52w !== null ? `52w: ${d.position52w.toFixed(0)}%` : ""
      const momentum = d.momentum?.trend ? `Trend: ${d.momentum.trend}` : ""
      ctx += `- ${intel.symbol} | Score: ${intel.score}/100 | Signal: ${intel.signal.toUpperCase()}`
      ctx += ` | $${d.price?.toFixed(2) ?? "?"}`
      if (d.change24hPct !== null) ctx += ` (${d.change24hPct >= 0 ? "+" : ""}${d.change24hPct.toFixed(2)}%)`
      ctx += ` | ${[recsStr, metricsStr, pos52w, momentum].filter(Boolean).join(" | ")}`
      if (intel.tags) ctx += ` | Tags: ${intel.tags}`
      ctx += `\n`
    }
  }

  // Learning insights
  try {
    const learningCtx = await getLearningInsights()
    if (learningCtx && learningCtx.length > 30) {
      ctx += `\nLEARNING ENGINE:\n${learningCtx}\n`
    }
  } catch { /* learning tables may not exist yet */ }

  ctx += `---END CONTEXT---\n`

  // Safety truncation
  if (ctx.length > MAX_CHARS) {
    ctx = ctx.substring(0, MAX_CHARS - 20) + "\n---END CONTEXT---\n"
  }

  return ctx
}
