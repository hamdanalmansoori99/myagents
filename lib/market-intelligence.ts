import { prisma } from "@/lib/prisma"
import {
  fetchStockQuote,
  fetchCryptoPrice,
  fetchAnalystRecommendations,
  fetchStockMetrics,
  fetchStockCandles,
  detectAssetType,
  type AnalystRecommendation,
  type StockMetrics,
} from "@/lib/market-data"
import { getHalalStocks, getHalalCryptos } from "@/lib/halal-filter"

// ---------- Types ----------

export interface MarketIntelData {
  price: number
  change24hPct: number | null
  recommendations: AnalystRecommendation | null
  metrics: StockMetrics | null
  momentum: {
    trend: "bullish" | "bearish" | "neutral"
    strength: number // 0-100
    sma10: number | null
    sma20: number | null
    priceVsSma20: number | null // % above/below 20-day SMA
    volumeSpike: boolean
  } | null
  position52w: number | null // 0 = at 52w low, 100 = at 52w high
  analystConsensus: string | null // "strong_buy" | "buy" | "hold" | "sell"
  analystScore: number // 0-100 from analyst recs
}

// ---------- Score computation ----------

function computeAnalystScore(recs: AnalystRecommendation | null): { score: number; consensus: string } {
  if (!recs) return { score: 50, consensus: "unknown" }
  const total = recs.strongBuy + recs.buy + recs.hold + recs.sell + recs.strongSell
  if (total === 0) return { score: 50, consensus: "unknown" }

  // Weighted score: strongBuy=5, buy=4, hold=3, sell=2, strongSell=1
  const weighted = (recs.strongBuy * 5 + recs.buy * 4 + recs.hold * 3 + recs.sell * 2 + recs.strongSell * 1) / total
  const score = ((weighted - 1) / 4) * 100 // normalize to 0-100

  let consensus = "hold"
  if (weighted >= 4.2) consensus = "strong_buy"
  else if (weighted >= 3.5) consensus = "buy"
  else if (weighted >= 2.5) consensus = "hold"
  else if (weighted >= 1.8) consensus = "sell"
  else consensus = "strong_sell"

  return { score, consensus }
}

function computeMomentum(closes: number[], volumes: number[]): {
  trend: "bullish" | "bearish" | "neutral"
  strength: number
  sma10: number | null
  sma20: number | null
  priceVsSma20: number | null
  volumeSpike: boolean
} {
  if (closes.length < 5) {
    return { trend: "neutral", strength: 50, sma10: null, sma20: null, priceVsSma20: null, volumeSpike: false }
  }

  const current = closes[closes.length - 1]

  // Simple Moving Averages
  const sma10 = closes.length >= 10
    ? closes.slice(-10).reduce((a, b) => a + b, 0) / 10
    : null
  const sma20 = closes.length >= 20
    ? closes.slice(-20).reduce((a, b) => a + b, 0) / 20
    : null

  // Price vs SMA20
  const priceVsSma20 = sma20 ? ((current - sma20) / sma20) * 100 : null

  // Trend: compare last 5 closes
  const recent5 = closes.slice(-5)
  const older5 = closes.slice(-10, -5)
  const recentAvg = recent5.reduce((a, b) => a + b, 0) / recent5.length
  const olderAvg = older5.length > 0 ? older5.reduce((a, b) => a + b, 0) / older5.length : recentAvg

  const trendPct = ((recentAvg - olderAvg) / olderAvg) * 100

  let trend: "bullish" | "bearish" | "neutral" = "neutral"
  if (trendPct > 1.5) trend = "bullish"
  else if (trendPct < -1.5) trend = "bearish"

  // Momentum strength: 0-100
  // Based on how consistently price has been rising/falling
  let upDays = 0
  for (let i = 1; i < Math.min(closes.length, 20); i++) {
    if (closes[closes.length - i] > closes[closes.length - i - 1]) upDays++
  }
  const upRatio = upDays / Math.min(closes.length - 1, 19)
  const strength = Math.round(upRatio * 100)

  // Volume spike: last volume > 1.5x average
  let volumeSpike = false
  if (volumes.length >= 10) {
    const avgVol = volumes.slice(-10, -1).reduce((a, b) => a + b, 0) / 9
    const lastVol = volumes[volumes.length - 1]
    volumeSpike = lastVol > avgVol * 1.5
  }

  return { trend, strength, sma10, sma20, priceVsSma20, volumeSpike }
}

function compute52wPosition(price: number, metrics: StockMetrics | null): number | null {
  if (!metrics?.week52High || !metrics?.week52Low) return null
  const range = metrics.week52High - metrics.week52Low
  if (range <= 0) return null
  return ((price - metrics.week52Low) / range) * 100
}

function computeOverallScore(
  analystScore: number,
  momentum: { strength: number; trend: string; volumeSpike: boolean } | null,
  position52w: number | null
): number {
  let score = 0
  let weights = 0

  // Analyst score: 40% weight
  score += analystScore * 0.4
  weights += 0.4

  // Momentum: 35% weight
  if (momentum) {
    let momentumScore = momentum.strength
    if (momentum.trend === "bullish") momentumScore = Math.min(100, momentumScore + 15)
    if (momentum.volumeSpike) momentumScore = Math.min(100, momentumScore + 10)
    score += momentumScore * 0.35
    weights += 0.35
  }

  // 52w position: 25% weight — prefer stocks near lows (more upside)
  if (position52w !== null) {
    // Invert: near 52w low = higher opportunity score
    // But not too low (could be dying) — sweet spot is 20-50% range
    let posScore = 50
    if (position52w < 30) posScore = 75 // near lows = opportunity
    else if (position52w < 50) posScore = 65 // lower half = decent
    else if (position52w < 80) posScore = 45 // upper half = less upside
    else posScore = 30 // near highs = less room
    score += posScore * 0.25
    weights += 0.25
  }

  return weights > 0 ? Math.round(score / weights) : 50
}

function computeSignal(score: number): string {
  if (score >= 80) return "strong_buy"
  if (score >= 65) return "buy"
  if (score >= 40) return "hold"
  if (score >= 25) return "sell"
  return "strong_sell"
}

function computeTags(
  analystConsensus: string | null,
  momentum: { trend: string; volumeSpike: boolean; priceVsSma20: number | null } | null,
  position52w: number | null,
  changePct: number | null
): string {
  const tags: string[] = []

  if (analystConsensus === "strong_buy" || analystConsensus === "buy") tags.push("analyst_favorite")
  if (momentum?.trend === "bullish") tags.push("momentum")
  if (momentum?.volumeSpike) tags.push("volume_spike")
  if (position52w !== null && position52w < 25) tags.push("near_52w_low")
  if (position52w !== null && position52w > 90) tags.push("near_52w_high")
  if (momentum?.priceVsSma20 !== null && momentum?.priceVsSma20 !== undefined && momentum.priceVsSma20 < -5) tags.push("oversold")
  if (momentum?.priceVsSma20 !== null && momentum?.priceVsSma20 !== undefined && momentum.priceVsSma20 > 10) tags.push("overbought")
  if (changePct !== null && changePct > 3) tags.push("hot_today")
  if (changePct !== null && changePct < -3) tags.push("dip")

  return tags.join(",")
}

// ---------- Scan a single stock ----------

export async function analyzeStock(symbol: string): Promise<void> {
  const quote = await fetchStockQuote(symbol)
  if (!quote || quote.price <= 0) return

  // Fetch enriched data (3 API calls per stock)
  const [recs, metrics, candles] = await Promise.all([
    fetchAnalystRecommendations(symbol),
    fetchStockMetrics(symbol),
    fetchStockCandles(symbol, "D", 30),
  ])

  const { score: analystScore, consensus } = computeAnalystScore(recs)
  const momentum = candles ? computeMomentum(candles.closes, candles.volumes) : null
  const position52w = compute52wPosition(quote.price, metrics)
  const overallScore = computeOverallScore(analystScore, momentum, position52w)
  const signal = computeSignal(overallScore)
  const tags = computeTags(consensus, momentum, position52w, quote.changePercent24h)

  const intelData: MarketIntelData = {
    price: quote.price,
    change24hPct: quote.changePercent24h,
    recommendations: recs,
    metrics,
    momentum,
    position52w,
    analystConsensus: consensus,
    analystScore,
  }

  // Upsert into MarketIntel
  const existing = await prisma.marketIntel.findUnique({ where: { symbol } })
  if (existing) {
    await prisma.marketIntel.update({
      where: { symbol },
      data: {
        assetType: "stock",
        data: intelData as any,
        score: overallScore,
        signal,
        tags,
        fetchedAt: new Date(),
      },
    })
  } else {
    await prisma.marketIntel.create({
      data: {
        symbol,
        assetType: "stock",
        data: intelData as any,
        score: overallScore,
        signal,
        tags,
      },
    })
  }
}

// ---------- Scan a single crypto ----------

export async function analyzeCrypto(symbol: string): Promise<void> {
  const quote = await fetchCryptoPrice(symbol)
  if (!quote || quote.price <= 0) return

  // Crypto: no Finnhub data, use price action only
  let trend: "bullish" | "bearish" | "neutral" = "neutral"
  let strength = 50

  // Simple momentum from 24h change
  if (quote.changePercent24h !== null) {
    if (quote.changePercent24h > 2) { trend = "bullish"; strength = 65 }
    else if (quote.changePercent24h < -2) { trend = "bearish"; strength = 35 }
  }

  const momentum = {
    trend,
    strength,
    sma10: null as number | null,
    sma20: null as number | null,
    priceVsSma20: null as number | null,
    volumeSpike: false,
  }

  const overallScore = momentum.strength
  const signal = computeSignal(overallScore)
  const tags = computeTags(null, momentum, null, quote.changePercent24h)

  const intelData: MarketIntelData = {
    price: quote.price,
    change24hPct: quote.changePercent24h,
    recommendations: null,
    metrics: null,
    momentum,
    position52w: null,
    analystConsensus: null,
    analystScore: 50,
  }

  const existing = await prisma.marketIntel.findUnique({ where: { symbol } })
  if (existing) {
    await prisma.marketIntel.update({
      where: { symbol },
      data: { assetType: "crypto", data: intelData as any, score: overallScore, signal, tags, fetchedAt: new Date() },
    })
  } else {
    await prisma.marketIntel.create({
      data: { symbol, assetType: "crypto", data: intelData as any, score: overallScore, signal, tags },
    })
  }
}

// ---------- Full market scan ----------

// Progress tracker that can be read by the API
export const scanProgress = { stocks: 0, cryptos: 0 }

export async function runFullMarketScan(): Promise<{
  stocksScanned: number
  cryptosScanned: number
  topOpportunities: { symbol: string; score: number; signal: string; tags: string }[]
}> {
  const halalStocks = getHalalStocks()
  const halalCryptos = getHalalCryptos()

  scanProgress.stocks = 0
  scanProgress.cryptos = 0

  // Scan cryptos FIRST (fast, no throttle needed — Binance has generous limits)
  for (const sym of halalCryptos) {
    try {
      await analyzeCrypto(sym)
      scanProgress.cryptos++
    } catch (err) {
      console.error(`Failed to analyze crypto ${sym}:`, err)
    }
  }
  console.log(`[Market Intel] Crypto scan complete: ${scanProgress.cryptos}/${halalCryptos.length}`)

  // Scan stocks with throttling (4 API calls per stock: quote + recs + metrics + candles)
  // Finnhub free tier: 60 calls/min → ~15 stocks/min → 4.2s between stocks
  for (const sym of halalStocks) {
    try {
      await analyzeStock(sym)
      scanProgress.stocks++
      if (scanProgress.stocks % 10 === 0) {
        console.log(`[Market Intel] Stock scan progress: ${scanProgress.stocks}/${halalStocks.length}`)
      }
      // Rate limit: ~4 calls per stock, need gap between stocks
      await new Promise((r) => setTimeout(r, 4200))
    } catch (err) {
      console.error(`Failed to analyze ${sym}:`, err)
    }
  }

  // Get top opportunities
  const topOpportunities = await prisma.marketIntel.findMany({
    orderBy: { score: "desc" },
    take: 10,
    select: { symbol: true, score: true, signal: true, tags: true },
  })

  return { stocksScanned: scanProgress.stocks, cryptosScanned: scanProgress.cryptos, topOpportunities }
}

// ---------- Quick scan (crypto only — no API key needed) ----------

export async function runQuickCryptoScan(): Promise<number> {
  const cryptos = getHalalCryptos()
  let scanned = 0
  for (const sym of cryptos) {
    try {
      await analyzeCrypto(sym)
      scanned++
    } catch { /* skip */ }
  }
  return scanned
}

// ---------- Get cached intel for UI ----------

export async function getMarketIntelSummary(): Promise<{
  strongBuys: any[]
  trending: any[]
  dips: any[]
  all: any[]
}> {
  const allIntel = await prisma.marketIntel.findMany({
    orderBy: { score: "desc" },
  })

  const strongBuys = allIntel.filter((i) =>
    i.signal === "strong_buy" || i.signal === "buy"
  ).slice(0, 15)

  const trending = allIntel.filter((i) =>
    i.tags.includes("momentum") || i.tags.includes("hot_today") || i.tags.includes("volume_spike")
  ).slice(0, 15)

  const dips = allIntel.filter((i) =>
    i.tags.includes("dip") || i.tags.includes("oversold") || i.tags.includes("near_52w_low")
  ).slice(0, 15)

  return { strongBuys, trending, dips, all: allIntel }
}
