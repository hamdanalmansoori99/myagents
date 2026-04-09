import { prisma } from "@/lib/prisma"
import type { AssetType, TraderQuote } from "@/lib/types"
import { isHalal } from "@/lib/halal-filter"

// Cache TTLs in milliseconds
const STOCK_CACHE_TTL = 5 * 60 * 1000  // 5 minutes
const CRYPTO_CACHE_TTL = 2 * 60 * 1000 // 2 minutes

// CoinGecko ID mapping for fallback
const COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", ADA: "cardano",
  XRP: "ripple", DOT: "polkadot", LINK: "chainlink", AVAX: "avalanche-2",
  ALGO: "algorand", NEAR: "near", MATIC: "matic-network", ATOM: "cosmos",
  FTM: "fantom", ONE: "harmony", VET: "vechain", HBAR: "hedera-hashgraph",
  XLM: "stellar", THETA: "theta-token", ICP: "internet-computer",
}

// Known crypto symbols for detection
const CRYPTO_SYMBOLS = new Set(Object.keys(COINGECKO_IDS))

export function detectAssetType(symbol: string): AssetType {
  const clean = symbol.toUpperCase().replace("USDT", "").replace("USD", "")
  return CRYPTO_SYMBOLS.has(clean) ? "crypto" : "stock"
}

function cleanCryptoSymbol(symbol: string): string {
  return symbol.toUpperCase().replace("USDT", "").replace("USD", "")
}

// ---------- Cached quote lookup ----------

export async function getCachedQuote(symbol: string): Promise<TraderQuote | null> {
  const cached = await prisma.priceCache.findUnique({ where: { symbol: symbol.toUpperCase() } })
  if (!cached) return null

  const age = Date.now() - cached.fetchedAt.getTime()
  const ttl = cached.assetType === "crypto" ? CRYPTO_CACHE_TTL : STOCK_CACHE_TTL
  if (age > ttl) return null // stale

  const halalCheck = isHalal(cached.symbol, cached.assetType as AssetType)
  return {
    symbol: cached.symbol,
    assetType: cached.assetType as AssetType,
    price: cached.price,
    change24h: cached.change24h,
    changePercent24h: cached.changePercent24h,
    high24h: cached.high24h,
    low24h: cached.low24h,
    volume: cached.volume,
    isHalal: halalCheck.halal,
    fetchedAt: cached.fetchedAt.toISOString(),
  }
}

async function saveToCache(data: {
  symbol: string
  assetType: string
  price: number
  change24h?: number | null
  changePercent24h?: number | null
  high24h?: number | null
  low24h?: number | null
  volume?: number | null
}) {
  const existing = await prisma.priceCache.findUnique({ where: { symbol: data.symbol } })
  if (existing) {
    await prisma.priceCache.update({
      where: { symbol: data.symbol },
      data: { ...data, fetchedAt: new Date() },
    })
  } else {
    await prisma.priceCache.create({
      data: { ...data, fetchedAt: new Date() },
    })
  }
}

// ---------- Stock quotes via Finnhub ----------

export async function fetchStockQuote(symbol: string): Promise<TraderQuote | null> {
  const upper = symbol.toUpperCase()

  // Check cache first
  const cached = await getCachedQuote(upper)
  if (cached) return cached

  const apiKey = process.env.FINNHUB_API_KEY
  if (!apiKey) {
    console.error("FINNHUB_API_KEY not set")
    return getStaleCache(upper)
  }

  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/quote?symbol=${upper}&token=${apiKey}`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) {
      console.error(`Finnhub error for ${upper}: ${res.status}`)
      return getStaleCache(upper)
    }

    const data = await res.json()
    // Finnhub returns { c: current, d: change, dp: pctChange, h: high, l: low, o: open, pc: prevClose, t: timestamp }
    if (!data.c || data.c === 0) {
      console.error(`Finnhub returned no price for ${upper}`)
      return getStaleCache(upper)
    }

    await saveToCache({
      symbol: upper,
      assetType: "stock",
      price: data.c,
      change24h: data.d ?? null,
      changePercent24h: data.dp ?? null,
      high24h: data.h ?? null,
      low24h: data.l ?? null,
    })

    const halalCheck = isHalal(upper, "stock")
    return {
      symbol: upper,
      assetType: "stock",
      price: data.c,
      change24h: data.d ?? null,
      changePercent24h: data.dp ?? null,
      high24h: data.h ?? null,
      low24h: data.l ?? null,
      volume: null,
      isHalal: halalCheck.halal,
      fetchedAt: new Date().toISOString(),
    }
  } catch (error) {
    console.error(`Finnhub fetch failed for ${upper}:`, error)
    return getStaleCache(upper)
  }
}

// ---------- Crypto quotes via Binance (primary) + CoinGecko (fallback) ----------

export async function fetchCryptoPrice(symbol: string): Promise<TraderQuote | null> {
  const clean = cleanCryptoSymbol(symbol)

  // Check cache first
  const cached = await getCachedQuote(clean)
  if (cached) return cached

  // Try Binance first
  const binanceResult = await fetchFromBinance(clean)
  if (binanceResult) return binanceResult

  // Fallback to CoinGecko
  const geckoResult = await fetchFromCoinGecko(clean)
  if (geckoResult) return geckoResult

  // Last resort: stale cache
  return getStaleCache(clean)
}

async function fetchFromBinance(symbol: string): Promise<TraderQuote | null> {
  try {
    const pair = `${symbol}USDT`
    const res = await fetch(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) return null

    const data = await res.json()
    const price = parseFloat(data.lastPrice)
    if (!price || isNaN(price)) return null

    const change = parseFloat(data.priceChange) || null
    const changePct = parseFloat(data.priceChangePercent) || null
    const high = parseFloat(data.highPrice) || null
    const low = parseFloat(data.lowPrice) || null
    const volume = parseFloat(data.volume) || null

    await saveToCache({
      symbol,
      assetType: "crypto",
      price,
      change24h: change,
      changePercent24h: changePct,
      high24h: high,
      low24h: low,
      volume,
    })

    const halalCheck = isHalal(symbol, "crypto")
    return {
      symbol,
      assetType: "crypto",
      price,
      change24h: change,
      changePercent24h: changePct,
      high24h: high,
      low24h: low,
      volume,
      isHalal: halalCheck.halal,
      fetchedAt: new Date().toISOString(),
    }
  } catch {
    return null
  }
}

async function fetchFromCoinGecko(symbol: string): Promise<TraderQuote | null> {
  const geckoId = COINGECKO_IDS[symbol]
  if (!geckoId) return null

  try {
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${geckoId}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_high_low_24h=true`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) return null

    const data = await res.json()
    const coinData = data[geckoId]
    if (!coinData?.usd) return null

    const price = coinData.usd
    const changePct = coinData.usd_24h_change ?? null
    const change = changePct !== null ? (price * changePct) / 100 : null
    const volume = coinData.usd_24h_vol ?? null
    const high = coinData.usd_24h_high ?? null
    const low = coinData.usd_24h_low ?? null

    await saveToCache({
      symbol,
      assetType: "crypto",
      price,
      change24h: change,
      changePercent24h: changePct,
      high24h: high,
      low24h: low,
      volume,
    })

    const halalCheck = isHalal(symbol, "crypto")
    return {
      symbol,
      assetType: "crypto",
      price,
      change24h: change,
      changePercent24h: changePct,
      high24h: high,
      low24h: low,
      volume,
      isHalal: halalCheck.halal,
      fetchedAt: new Date().toISOString(),
    }
  } catch {
    return null
  }
}

// ---------- Stale cache fallback ----------

async function getStaleCache(symbol: string): Promise<TraderQuote | null> {
  const cached = await prisma.priceCache.findUnique({ where: { symbol } })
  if (!cached) return null

  const halalCheck = isHalal(cached.symbol, cached.assetType as AssetType)
  return {
    symbol: cached.symbol,
    assetType: cached.assetType as AssetType,
    price: cached.price,
    change24h: cached.change24h,
    changePercent24h: cached.changePercent24h,
    high24h: cached.high24h,
    low24h: cached.low24h,
    volume: cached.volume,
    isHalal: halalCheck.halal,
    fetchedAt: cached.fetchedAt.toISOString(),
  }
}

// ---------- Batch fetch ----------

export async function fetchQuote(symbol: string, assetType?: AssetType): Promise<TraderQuote | null> {
  const type = assetType ?? detectAssetType(symbol)
  return type === "crypto" ? fetchCryptoPrice(symbol) : fetchStockQuote(symbol)
}

export async function fetchBatchQuotes(
  symbols: { symbol: string; assetType?: AssetType }[]
): Promise<TraderQuote[]> {
  // Fetch in parallel with a concurrency limit of 10
  const results: TraderQuote[] = []
  const batchSize = 10

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize)
    const batchResults = await Promise.all(
      batch.map(({ symbol, assetType }) => fetchQuote(symbol, assetType))
    )
    for (const r of batchResults) {
      if (r) results.push(r)
    }
  }

  return results
}

// ---------- Finnhub enriched data (for market intelligence) ----------

export interface AnalystRecommendation {
  strongBuy: number
  buy: number
  hold: number
  sell: number
  strongSell: number
  period: string
}

export interface StockMetrics {
  marketCap: number | null
  peRatio: number | null
  week52High: number | null
  week52Low: number | null
  week52HighDate: string | null
  week52LowDate: string | null
  avgVolume10d: number | null
  avgVolume3m: number | null
  beta: number | null
}

export async function fetchAnalystRecommendations(symbol: string): Promise<AnalystRecommendation | null> {
  const apiKey = process.env.FINNHUB_API_KEY
  if (!apiKey) return null

  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/stock/recommendation?symbol=${symbol}&token=${apiKey}`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null
    // Return the most recent recommendation
    return {
      strongBuy: data[0].strongBuy ?? 0,
      buy: data[0].buy ?? 0,
      hold: data[0].hold ?? 0,
      sell: data[0].sell ?? 0,
      strongSell: data[0].strongSell ?? 0,
      period: data[0].period ?? "",
    }
  } catch {
    return null
  }
}

export async function fetchStockMetrics(symbol: string): Promise<StockMetrics | null> {
  const apiKey = process.env.FINNHUB_API_KEY
  if (!apiKey) return null

  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/stock/metric?symbol=${symbol}&metric=all&token=${apiKey}`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    const m = data.metric || {}
    return {
      marketCap: m.marketCapitalization ?? null,
      peRatio: m.peBasicExclExtraTTM ?? m.peNormalizedAnnual ?? null,
      week52High: m["52WeekHigh"] ?? null,
      week52Low: m["52WeekLow"] ?? null,
      week52HighDate: m["52WeekHighDate"] ?? null,
      week52LowDate: m["52WeekLowDate"] ?? null,
      avgVolume10d: m["10DayAverageTradingVolume"] ?? null,
      avgVolume3m: m["3MonthAverageTradingVolume"] ?? null,
      beta: m.beta ?? null,
    }
  } catch {
    return null
  }
}

export async function fetchStockCandles(
  symbol: string,
  resolution = "D",
  days = 30
): Promise<{ closes: number[]; volumes: number[]; timestamps: number[] } | null> {
  const apiKey = process.env.FINNHUB_API_KEY
  if (!apiKey) return null

  const to = Math.floor(Date.now() / 1000)
  const from = to - days * 86400

  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/stock/candle?symbol=${symbol}&resolution=${resolution}&from=${from}&to=${to}&token=${apiKey}`,
      { next: { revalidate: 0 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (data.s !== "ok" || !data.c) return null
    return {
      closes: data.c,
      volumes: data.v || [],
      timestamps: data.t || [],
    }
  } catch {
    return null
  }
}

// Rate-limited batch fetch for Finnhub (respects 60/min)
export async function fetchBatchQuotesThrottled(
  symbols: string[],
  delayMs = 1100
): Promise<TraderQuote[]> {
  const results: TraderQuote[] = []
  for (const sym of symbols) {
    const q = await fetchStockQuote(sym)
    if (q) results.push(q)
    // Throttle to stay under 60/min
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs))
  }
  return results
}
