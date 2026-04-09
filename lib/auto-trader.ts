import { prisma } from "@/lib/prisma"
import { getOrCreatePortfolio, executeBuy, executeSell, refreshPortfolioValue, getPortfolioSummary } from "@/lib/paper-trading"
import { getMarketIntelSummary } from "@/lib/market-intelligence"
import { getAdaptiveValue, recordNewTradeOutcomes } from "@/lib/trade-learner"
import type { AssetType } from "@/lib/types"

// ========== CONFIGURATION ==========
// Tunable parameters — adjust strategy without touching logic

const CONFIG = {
  // Portfolio allocation limits
  CASH_RESERVE_PCT: 0.15,          // Keep 15% in cash always
  MAX_POSITION_PCT: 0.08,          // No single position > 8% of portfolio
  MAX_CRYPTO_PCT: 0.30,            // Crypto capped at 30% of portfolio
  MAX_POSITIONS: 20,               // Maximum concurrent positions

  // Entry thresholds
  BUY_MIN_SCORE: 68,               // Minimum score to open a new position
  STRONG_BUY_SCORE: 78,            // Score for larger position sizes

  // Exit thresholds
  SELL_SCORE: 30,                   // Below this = sell 75%
  STRONG_SELL_SCORE: 20,            // Below this = sell 100%

  // Position sizing
  BASE_POSITION_PCT: 0.04,         // Default 4% of portfolio per position
  STRONG_BUY_MULTIPLIER: 1.5,      // Strong buys get 6%

  // Risk limits
  MAX_TRADES_PER_RUN: 12,          // Cap trades per auto-trade run
  MIN_TRADE_VALUE: 50,             // Skip trades under $50
} as const

// ========== TYPES ==========

interface TradeDecision {
  symbol: string
  assetType: AssetType
  action: "buy" | "sell"
  shares: number
  price: number
  reasoning: string
  score: number
  signal: string
}

export interface AutoTraderResult {
  tradesExecuted: TradeDecision[]
  skipped: { symbol: string; reason: string }[]
  summary: string
  portfolioAfter: {
    cash: number
    totalValue: number
    positionCount: number
  }
}

// ========== CORE ENGINE ==========

export async function runAutoTrader(): Promise<AutoTraderResult> {
  console.log("[AutoTrader] Starting auto-trade cycle...")

  const tradesExecuted: TradeDecision[] = []
  const skipped: { symbol: string; reason: string }[] = []
  let tradeCount = 0

  // 0. Load adaptive thresholds from learning engine
  const BUY_MIN = await getAdaptiveValue("BUY_MIN_SCORE", CONFIG.BUY_MIN_SCORE)
  const SELL_THRESHOLD = await getAdaptiveValue("SELL_SCORE", CONFIG.SELL_SCORE)
  const STRONG_SELL_THRESHOLD = await getAdaptiveValue("STRONG_SELL_SCORE", CONFIG.STRONG_SELL_SCORE)
  const STRONG_MULT = await getAdaptiveValue("STRONG_BUY_MULTIPLIER", CONFIG.STRONG_BUY_MULTIPLIER)
  const WEAK_PENALTY = await getAdaptiveValue("WEAK_PATTERN_PENALTY", 1.0)

  // Load learned weak/strong patterns for position sizing
  const weakPatterns = new Set<string>()
  const strongPatterns = new Set<string>()
  try {
    const lessons = await prisma.strategyLesson.findMany({
      where: { confidence: { gte: 60 }, isActive: true },
    })
    for (const lesson of lessons) {
      if (lesson.category === "tag_combo" && (lesson.winRate7d ?? 50) < 40) weakPatterns.add(lesson.key)
      if (lesson.category === "tag_combo" && (lesson.winRate7d ?? 50) >= 75 && (lesson.avgReturn7d ?? 0) > 1) strongPatterns.add(lesson.key)
    }
  } catch { /* learning data may not exist yet */ }

  console.log(`[AutoTrader] Adaptive thresholds: BUY>=${BUY_MIN}, SELL<=${SELL_THRESHOLD}, StrongMult=${STRONG_MULT}`)
  if (strongPatterns.size > 0) console.log(`[AutoTrader] Strong patterns: ${[...strongPatterns].join(", ")}`)
  if (weakPatterns.size > 0) console.log(`[AutoTrader] Weak patterns: ${[...weakPatterns].join(", ")}`)

  // 1. Refresh portfolio prices first
  await refreshPortfolioValue()

  // 2. Get current state
  const portfolio = await getOrCreatePortfolio()
  const intel = await getMarketIntelSummary()

  if (intel.all.length === 0) {
    return {
      tradesExecuted: [],
      skipped: [],
      summary: "No market intelligence data available. Run a market scan first.",
      portfolioAfter: { cash: portfolio.cash, totalValue: portfolio.totalValue, positionCount: portfolio.positions.length },
    }
  }

  const totalValue = portfolio.totalValue
  const positionMap = new Map(portfolio.positions.map((p) => [p.symbol, p]))

  // Compute current crypto allocation
  let cryptoValue = portfolio.positions
    .filter((p) => p.assetType === "crypto")
    .reduce((sum, p) => sum + p.shares * p.currentPrice, 0)

  // ========== PHASE 1: SELL DECISIONS ==========
  // Sell deteriorating positions first to free capital

  for (const pos of portfolio.positions) {
    if (tradeCount >= CONFIG.MAX_TRADES_PER_RUN) break

    const intelEntry = intel.all.find((i) => i.symbol === pos.symbol)
    if (!intelEntry) {
      skipped.push({ symbol: pos.symbol, reason: "No intel data — keeping position" })
      continue
    }

    const score = intelEntry.score
    const signal = intelEntry.signal

    // Strong sell: liquidate entire position
    if (score <= STRONG_SELL_THRESHOLD) {
      const reasoning = `AUTO-SELL 100%: ${pos.symbol} score dropped to ${score} (${signal}). ` +
        `Tags: [${intelEntry.tags}]. Liquidating to prevent further losses.`

      const result = await executeSell(pos.symbol, pos.shares)
      if (result.success && result.trade) {
        tradesExecuted.push({
          symbol: pos.symbol,
          assetType: pos.assetType as AssetType,
          action: "sell",
          shares: pos.shares,
          price: result.trade.price,
          reasoning,
          score,
          signal,
        })
        // Tag the trade as auto
        await prisma.trade.update({
          where: { id: result.trade.id },
          data: { reasoning, isAuto: true },
        })
        tradeCount++
        if (pos.assetType === "crypto") cryptoValue -= pos.shares * result.trade.price
      }
    }
    // Sell signal: reduce position by 75%
    else if (score <= SELL_THRESHOLD) {
      const sharesToSell = pos.shares * 0.75
      if (sharesToSell * pos.currentPrice < CONFIG.MIN_TRADE_VALUE) {
        skipped.push({ symbol: pos.symbol, reason: `Sell amount too small ($${(sharesToSell * pos.currentPrice).toFixed(0)})` })
        continue
      }

      const reasoning = `AUTO-SELL 75%: ${pos.symbol} score ${score} (${signal}). ` +
        `Tags: [${intelEntry.tags}]. Reducing exposure while keeping small position.`

      const roundedShares = pos.assetType === "crypto" ? sharesToSell : Math.floor(sharesToSell)
      if (roundedShares <= 0) continue

      const result = await executeSell(pos.symbol, roundedShares)
      if (result.success && result.trade) {
        tradesExecuted.push({
          symbol: pos.symbol,
          assetType: pos.assetType as AssetType,
          action: "sell",
          shares: roundedShares,
          price: result.trade.price,
          reasoning,
          score,
          signal,
        })
        await prisma.trade.update({
          where: { id: result.trade.id },
          data: { reasoning, isAuto: true },
        })
        tradeCount++
        if (pos.assetType === "crypto") cryptoValue -= roundedShares * result.trade.price
      }
    }
  }

  // ========== PHASE 2: BUY DECISIONS ==========
  // Recalculate available cash after sells

  const updatedPortfolio = await getOrCreatePortfolio()
  const updatedTotalValue = updatedPortfolio.totalValue
  const cashReserve = updatedTotalValue * CONFIG.CASH_RESERVE_PCT
  let availableCash = updatedPortfolio.cash - cashReserve
  let currentPositionCount = updatedPortfolio.positions.length
  const currentPositions = new Set(updatedPortfolio.positions.map((p) => p.symbol))

  // Get buy candidates: assets with high scores that we don't already hold
  const buyCandidates = intel.all
    .filter((entry) => {
      // Must have high enough score (adaptive threshold from learning)
      if (entry.score < BUY_MIN) return false
      // Must be a buy or strong_buy signal
      if (entry.signal !== "buy" && entry.signal !== "strong_buy") return false
      // Must not already hold
      if (currentPositions.has(entry.symbol)) return false
      return true
    })
    .sort((a, b) => b.score - a.score) // Highest score first

  for (const candidate of buyCandidates) {
    if (tradeCount >= CONFIG.MAX_TRADES_PER_RUN) {
      skipped.push({ symbol: candidate.symbol, reason: "Max trades per run reached" })
      continue
    }
    if (availableCash < CONFIG.MIN_TRADE_VALUE) {
      skipped.push({ symbol: candidate.symbol, reason: "Insufficient available cash" })
      continue
    }
    if (currentPositionCount >= CONFIG.MAX_POSITIONS) {
      skipped.push({ symbol: candidate.symbol, reason: "Max positions reached" })
      continue
    }

    const assetType = candidate.assetType as AssetType
    const price = candidate.data?.price || 0
    if (price <= 0) {
      skipped.push({ symbol: candidate.symbol, reason: "Invalid price" })
      continue
    }

    // Crypto allocation check
    if (assetType === "crypto") {
      const maxCryptoValue = updatedTotalValue * CONFIG.MAX_CRYPTO_PCT
      if (cryptoValue >= maxCryptoValue) {
        skipped.push({ symbol: candidate.symbol, reason: `Crypto allocation limit (${CONFIG.MAX_CRYPTO_PCT * 100}%) reached` })
        continue
      }
    }

    // Calculate position size (with learning adjustments)
    let learningMultiplier = 1.0
    const candidateTags = (candidate.tags || "").split(",").filter(Boolean)

    // Boost for strong learned patterns
    for (const tag of candidateTags) {
      if (strongPatterns.has(tag)) { learningMultiplier *= 1.25; break }
      for (const sp of strongPatterns) {
        if (sp.includes("+") && sp.split("+").every((t) => candidateTags.includes(t))) {
          learningMultiplier *= 1.3
          break
        }
      }
    }

    // Penalize for weak learned patterns
    for (const tag of candidateTags) {
      if (weakPatterns.has(tag)) { learningMultiplier *= WEAK_PENALTY; break }
      for (const wp of weakPatterns) {
        if (wp.includes("+") && wp.split("+").every((t) => candidateTags.includes(t))) {
          learningMultiplier *= WEAK_PENALTY
          break
        }
      }
    }

    const shares = calculatePositionSize(
      candidate.score,
      candidate.signal,
      price,
      assetType,
      updatedTotalValue,
      availableCash,
      STRONG_MULT,
      learningMultiplier,
    )

    if (shares <= 0) {
      skipped.push({ symbol: candidate.symbol, reason: "Position size too small" })
      continue
    }

    const tradeValue = shares * price
    const allocationPct = ((tradeValue / updatedTotalValue) * 100).toFixed(1)

    // Build reasoning
    const d = candidate.data || {}
    const recsStr = d.recommendations
      ? `Analysts: ${d.recommendations.strongBuy}SB ${d.recommendations.buy}B ${d.recommendations.hold}H ${d.recommendations.sell}S`
      : "No analyst data"
    const momStr = d.momentum ? `Trend: ${d.momentum.trend} (${d.momentum.strength}/100)` : ""
    const pos52Str = d.position52w !== null && d.position52w !== undefined ? `52w: ${d.position52w.toFixed(0)}%` : ""

    const learnStr = learningMultiplier !== 1.0 ? ` Learning adj: ${learningMultiplier.toFixed(2)}x.` : ""

    const reasoning =
      `AUTO-BUY: ${candidate.symbol} score ${candidate.score} (${candidate.signal}). ` +
      `Tags: [${candidate.tags}]. $${tradeValue.toFixed(2)} (${allocationPct}% of portfolio). ` +
      `${recsStr}. ${momStr}. ${pos52Str}.${learnStr}`.replace(/\.\s*\./g, ".")

    const result = await executeBuy(candidate.symbol, assetType, shares)
    if (result.success && result.trade) {
      tradesExecuted.push({
        symbol: candidate.symbol,
        assetType,
        action: "buy",
        shares,
        price: result.trade.price,
        reasoning,
        score: candidate.score,
        signal: candidate.signal,
      })
      await prisma.trade.update({
        where: { id: result.trade.id },
        data: { reasoning, isAuto: true },
      })
      tradeCount++
      availableCash -= result.trade.total
      currentPositionCount++
      currentPositions.add(candidate.symbol)
      if (assetType === "crypto") cryptoValue += result.trade.total
    } else {
      skipped.push({ symbol: candidate.symbol, reason: result.error || "Trade failed" })
    }
  }

  // ========== PHASE 3: ADD TO WINNING POSITIONS ==========
  // If we still have cash and trades, increase strong positions

  if (tradeCount < CONFIG.MAX_TRADES_PER_RUN && availableCash > CONFIG.MIN_TRADE_VALUE) {
    const existingPositions = updatedPortfolio.positions
    const addCandidates = intel.all
      .filter((entry) => {
        if (entry.score < CONFIG.STRONG_BUY_SCORE) return false
        if (entry.signal !== "strong_buy") return false
        return currentPositions.has(entry.symbol)
      })
      .sort((a, b) => b.score - a.score)

    for (const candidate of addCandidates) {
      if (tradeCount >= CONFIG.MAX_TRADES_PER_RUN || availableCash < CONFIG.MIN_TRADE_VALUE) break

      const pos = existingPositions.find((p) => p.symbol === candidate.symbol)
      if (!pos) continue

      const assetType = pos.assetType as AssetType
      const price = candidate.data?.price || pos.currentPrice
      if (price <= 0) continue

      // Check if position is already at max allocation
      const currentAllocation = (pos.shares * price) / updatedTotalValue
      if (currentAllocation >= CONFIG.MAX_POSITION_PCT) {
        skipped.push({ symbol: candidate.symbol, reason: `Already at max allocation (${(currentAllocation * 100).toFixed(1)}%)` })
        continue
      }

      // Add half the normal position size
      const maxAdd = (CONFIG.MAX_POSITION_PCT * updatedTotalValue - pos.shares * price) / price
      const baseShares = calculatePositionSize(candidate.score, candidate.signal, price, assetType, updatedTotalValue, availableCash)
      const addShares = Math.min(baseShares * 0.5, maxAdd)

      const finalShares = assetType === "crypto" ? addShares : Math.floor(addShares)
      if (finalShares <= 0 || finalShares * price < CONFIG.MIN_TRADE_VALUE) continue

      const reasoning =
        `AUTO-ADD: Adding to ${candidate.symbol} (score ${candidate.score}, ${candidate.signal}). ` +
        `Existing position of ${pos.shares} shares. Tags: [${candidate.tags}].`

      const result = await executeBuy(candidate.symbol, assetType, finalShares)
      if (result.success && result.trade) {
        tradesExecuted.push({
          symbol: candidate.symbol,
          assetType,
          action: "buy",
          shares: finalShares,
          price: result.trade.price,
          reasoning,
          score: candidate.score,
          signal: candidate.signal,
        })
        await prisma.trade.update({
          where: { id: result.trade.id },
          data: { reasoning, isAuto: true },
        })
        tradeCount++
        availableCash -= result.trade.total
      }
    }
  }

  // ========== RECORD OUTCOMES FOR LEARNING ==========

  try {
    const recorded = await recordNewTradeOutcomes()
    if (recorded > 0) console.log(`[AutoTrader] Recorded ${recorded} trade outcomes for learning`)
  } catch (err) {
    console.error("[AutoTrader] Failed to record outcomes:", err)
  }

  // ========== FINAL SUMMARY ==========

  const finalPortfolio = await getPortfolioSummary()

  const buyCount = tradesExecuted.filter((t) => t.action === "buy").length
  const sellCount = tradesExecuted.filter((t) => t.action === "sell").length
  const totalBought = tradesExecuted.filter((t) => t.action === "buy").reduce((sum, t) => sum + t.shares * t.price, 0)
  const totalSold = tradesExecuted.filter((t) => t.action === "sell").reduce((sum, t) => sum + t.shares * t.price, 0)

  const summary = tradesExecuted.length === 0
    ? "No trades executed this cycle. Portfolio unchanged."
    : `Executed ${tradesExecuted.length} trades: ${buyCount} buys ($${totalBought.toFixed(0)}), ` +
      `${sellCount} sells ($${totalSold.toFixed(0)}). ` +
      `Portfolio: $${finalPortfolio.totalValue.toFixed(0)} | Cash: $${finalPortfolio.cash.toFixed(0)} | ` +
      `Positions: ${finalPortfolio.positions.length}`

  console.log(`[AutoTrader] ${summary}`)

  return {
    tradesExecuted,
    skipped,
    summary,
    portfolioAfter: {
      cash: finalPortfolio.cash,
      totalValue: finalPortfolio.totalValue,
      positionCount: finalPortfolio.positions.length,
    },
  }
}

// ========== POSITION SIZING ==========

function calculatePositionSize(
  score: number,
  signal: string,
  price: number,
  assetType: AssetType,
  portfolioTotalValue: number,
  availableCash: number,
  strongMultiplier: number = CONFIG.STRONG_BUY_MULTIPLIER,
  learningMultiplier: number = 1.0,
): number {
  // Base allocation percentage
  let allocationPct = CONFIG.BASE_POSITION_PCT

  // Scale up for strong conviction
  if (signal === "strong_buy" || score >= CONFIG.STRONG_BUY_SCORE) {
    allocationPct *= strongMultiplier
  }

  // Apply learning adjustment
  allocationPct *= learningMultiplier

  // Further scale by score (80 → 80% of allocation, 100 → 100%)
  const scoreMultiplier = score / 100
  allocationPct *= scoreMultiplier

  // Convert to dollar amount
  let dollarAmount = portfolioTotalValue * allocationPct

  // Cap to available cash
  dollarAmount = Math.min(dollarAmount, availableCash)

  // Cap to max position size
  dollarAmount = Math.min(dollarAmount, portfolioTotalValue * CONFIG.MAX_POSITION_PCT)

  // Skip if below minimum
  if (dollarAmount < CONFIG.MIN_TRADE_VALUE) return 0

  // Convert to shares: stocks = whole shares, crypto = fractional
  if (assetType === "crypto") {
    // Round to reasonable precision based on price
    if (price >= 1000) return Math.round((dollarAmount / price) * 100000) / 100000    // 5 decimal places for BTC etc.
    if (price >= 1) return Math.round((dollarAmount / price) * 1000) / 1000            // 3 decimal places
    return Math.round(dollarAmount / price)                                             // Whole units for sub-dollar
  } else {
    return Math.floor(dollarAmount / price) // Whole shares for stocks
  }
}
