"use client"

import { useEffect, useState } from "react"
import { RefreshCw, TrendingUp, TrendingDown, Shield, Plus, Search, Zap, Target, ArrowDown, BarChart3, Star } from "lucide-react"
import type { TraderQuote } from "@/lib/types"
import { cn } from "@/lib/utils"

interface MarketTabProps {
  color: string
  onAskTrader: (prompt: string) => void
}

type ViewMode = "intel" | "stocks" | "crypto"

interface IntelEntry {
  id: string
  symbol: string
  assetType: string
  score: number
  signal: string
  tags: string
  data: {
    price: number
    change24hPct: number | null
    analystConsensus: string | null
    analystScore: number
    position52w: number | null
    momentum: {
      trend: string
      strength: number
      volumeSpike: boolean
    } | null
    recommendations: {
      strongBuy: number
      buy: number
      hold: number
      sell: number
      strongSell: number
    } | null
    metrics: {
      marketCap: number | null
      peRatio: number | null
      week52High: number | null
      week52Low: number | null
    } | null
  }
}

interface IntelSummary {
  strongBuys: IntelEntry[]
  trending: IntelEntry[]
  dips: IntelEntry[]
  all: IntelEntry[]
}

export default function MarketTab({ color, onAskTrader }: MarketTabProps) {
  const [intel, setIntel] = useState<IntelSummary | null>(null)
  const [halalStocks, setHalalStocks] = useState<string[]>([])
  const [halalCryptos, setHalalCryptos] = useState<string[]>([])
  const [quotes, setQuotes] = useState<TraderQuote[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [scanStatus, setScanStatus] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>("intel")
  const [searchFilter, setSearchFilter] = useState("")
  const [addingSymbol, setAddingSymbol] = useState<string | null>(null)

  async function loadData() {
    setLoading(true)
    try {
      const [intelRes, halalRes] = await Promise.all([
        fetch("/api/trader/intel"),
        fetch("/api/trader/halal?list=true"),
      ])

      if (intelRes.ok) {
        const data = await intelRes.json()
        setIntel(data)
        // Check if a background scan is running
        if (data.scanStatus?.status === "scanning") {
          setScanning(true)
          setScanStatus(`Scanning... ${data.scanStatus.stocks || 0} stocks + ${data.scanStatus.cryptos || 0} cryptos`)
        } else if (scanning && data.scanStatus?.status === "done") {
          setScanning(false)
          setScanStatus(null)
        }
      }

      if (halalRes.ok) {
        const data = await halalRes.json()
        setHalalStocks(data.stocks || [])
        setHalalCryptos(data.cryptos || [])

        // Fetch crypto prices for the crypto tab
        const cryptoSymbols = (data.cryptos || []).join(",")
        if (cryptoSymbols) {
          const qRes = await fetch(`/api/trader/quotes?symbols=${cryptoSymbols}`)
          if (qRes.ok) {
            const qData = await qRes.json()
            setQuotes(qData.quotes || [])
          }
        }
      }
    } catch (err) {
      console.error("Market tab load error:", err)
    }
    setLoading(false)
  }

  // Poll for results while scan is running
  useEffect(() => {
    if (!scanning) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/trader/intel")
        if (res.ok) {
          const data = await res.json()
          setIntel(data)
          if (data.scanStatus?.status === "scanning") {
            setScanStatus(`Scanning... ${data.scanStatus.stocks || 0} stocks + ${data.scanStatus.cryptos || 0} cryptos analyzed`)
          } else if (data.scanStatus?.status === "done") {
            setScanning(false)
            setScanStatus(null)
          }
        }
      } catch { /* silent */ }
    }, 8000) // Poll every 8 seconds
    return () => clearInterval(interval)
  }, [scanning])

  async function runScan() {
    setScanning(true)
    setScanStatus("Starting full market scan (65 stocks + 19 cryptos)...")
    try {
      // Fire full scan (stocks + crypto) — returns immediately, runs in background
      const res = await fetch("/api/trader/intel?mode=full", { method: "POST" })
      if (res.ok) {
        const data = await res.json()
        if (data.status === "already_scanning") {
          setScanStatus("Scan already in progress...")
        } else {
          setScanStatus("Full scan started — analyzing stocks with Finnhub + cryptos with Binance...")
        }
      }
    } catch {
      setScanning(false)
      setScanStatus(null)
    }
  }

  async function addToWatchlist(symbol: string) {
    setAddingSymbol(symbol)
    try {
      await fetch("/api/trader/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol }),
      })
      await new Promise((r) => setTimeout(r, 400))
    } catch { /* silent */ }
    setAddingSymbol(null)
  }

  useEffect(() => { loadData() }, [])

  const hasIntel = intel && intel.all.length > 0

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <RefreshCw className="w-5 h-5 animate-spin text-white/20" />
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Halal Market Intelligence</h2>
        <div className="flex gap-2">
          <button
            onClick={runScan}
            disabled={scanning}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors disabled:opacity-50"
            style={{ color }}
          >
            <Zap className={cn("w-3 h-3", scanning && "animate-pulse")} />
            {scanning ? "Scanning..." : "Scan Market"}
          </button>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            style={{ color }}
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Scan Progress Banner */}
      {scanning && scanStatus && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border animate-pulse" style={{ backgroundColor: `${color}10`, borderColor: `${color}30` }}>
          <RefreshCw className="w-3 h-3 animate-spin" style={{ color }} />
          <span className="text-[11px]" style={{ color }}>{scanStatus}</span>
        </div>
      )}

      {/* View Mode Toggle */}
      <div className="flex items-center gap-2">
        <div className="flex bg-white/5 rounded-lg p-0.5 border border-white/5">
          <button
            onClick={() => setViewMode("intel")}
            className={cn("text-xs px-3 py-1.5 rounded-md transition-colors", viewMode === "intel" ? "bg-white/10 text-white" : "text-white/40")}
          >
            Intelligence
          </button>
          <button
            onClick={() => setViewMode("stocks")}
            className={cn("text-xs px-3 py-1.5 rounded-md transition-colors", viewMode === "stocks" ? "bg-white/10 text-white" : "text-white/40")}
          >
            Stocks ({halalStocks.length})
          </button>
          <button
            onClick={() => setViewMode("crypto")}
            className={cn("text-xs px-3 py-1.5 rounded-md transition-colors", viewMode === "crypto" ? "bg-white/10 text-white" : "text-white/40")}
          >
            Crypto ({halalCryptos.length})
          </button>
        </div>
        <div className="flex-1 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-white/20" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value.toUpperCase())}
            placeholder="Filter..."
            className="w-full pl-7 pr-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-white/20 focus:outline-none focus:border-white/20"
          />
        </div>
      </div>

      {/* INTEL VIEW */}
      {viewMode === "intel" && (
        <>
          {!hasIntel ? (
            <div className="bg-white/[0.02] border border-white/5 rounded-xl p-8 text-center">
              <Zap className="w-8 h-8 text-white/10 mx-auto mb-3" />
              <p className="text-sm text-white/30">No market intelligence yet</p>
              <p className="text-[10px] text-white/20 mt-1 mb-3">
                Hit &quot;Scan Market&quot; to analyze all 65 halal stocks + 19 cryptos with real-time intelligence
              </p>
              <button
                onClick={runScan}
                disabled={scanning}
                className="text-xs px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
                style={{ backgroundColor: `${color}20`, color }}
              >
                {scanning ? "Scanning..." : "Scan All Markets Now"}
              </button>
            </div>
          ) : (
            <>
              {/* Top Opportunities */}
              {intel!.strongBuys.length > 0 && (
                <IntelSection
                  title="Analyst Favorites"
                  icon={<Star className="w-3.5 h-3.5 text-yellow-400" />}
                  subtitle="High analyst consensus + momentum"
                  entries={intel!.strongBuys}
                  filter={searchFilter}
                  color={color}
                  onAsk={onAskTrader}
                  onAdd={addToWatchlist}
                  addingSymbol={addingSymbol}
                />
              )}

              {/* Trending */}
              {intel!.trending.length > 0 && (
                <IntelSection
                  title="Trending Now"
                  icon={<TrendingUp className="w-3.5 h-3.5 text-green-400" />}
                  subtitle="Momentum, volume spikes, hot movers"
                  entries={intel!.trending}
                  filter={searchFilter}
                  color={color}
                  onAsk={onAskTrader}
                  onAdd={addToWatchlist}
                  addingSymbol={addingSymbol}
                />
              )}

              {/* Buy the Dip */}
              {intel!.dips.length > 0 && (
                <IntelSection
                  title="Buy the Dip"
                  icon={<ArrowDown className="w-3.5 h-3.5 text-blue-400" />}
                  subtitle="Oversold, near 52-week lows, temporary dips"
                  entries={intel!.dips}
                  filter={searchFilter}
                  color={color}
                  onAsk={onAskTrader}
                  onAdd={addToWatchlist}
                  addingSymbol={addingSymbol}
                />
              )}

              {/* Full Ranked List */}
              <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
                <div className="px-3 py-2 border-b border-white/5 flex items-center gap-2">
                  <BarChart3 className="w-3.5 h-3.5 text-white/40" />
                  <h3 className="text-xs font-medium text-white/60">
                    All Scanned ({intel!.all.length}) — Ranked by Opportunity Score
                  </h3>
                </div>
                <div className="divide-y divide-white/5 max-h-[350px] overflow-y-auto">
                  {intel!.all
                    .filter((e) => !searchFilter || e.symbol.includes(searchFilter))
                    .map((entry) => (
                      <IntelRow
                        key={entry.symbol}
                        entry={entry}
                        color={color}
                        onAsk={onAskTrader}
                        onAdd={addToWatchlist}
                        addingSymbol={addingSymbol}
                      />
                    ))}
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* STOCKS VIEW */}
      {viewMode === "stocks" && (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3">
          <h3 className="text-xs font-medium text-white/40 mb-2">
            Halal Stocks — Add to watchlist to track prices
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {halalStocks
              .filter((s) => !searchFilter || s.includes(searchFilter))
              .map((s) => (
                <button
                  key={s}
                  onClick={() => addToWatchlist(s)}
                  disabled={addingSymbol === s}
                  className="text-[10px] px-2 py-1 rounded-md bg-white/5 text-white/40 hover:text-white/70 hover:bg-white/10 transition-colors border border-white/5 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* CRYPTO VIEW */}
      {viewMode === "crypto" && (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-2 border-b border-white/5 text-[10px] text-white/30">
            <span>Symbol</span>
            <span className="text-right w-20">Price</span>
            <span className="text-right w-16">24h %</span>
            <span className="w-14" />
          </div>
          <div className="divide-y divide-white/5 max-h-[400px] overflow-y-auto">
            {quotes
              .filter((q) => !searchFilter || q.symbol.includes(searchFilter))
              .sort((a, b) => Math.abs(b.changePercent24h ?? 0) - Math.abs(a.changePercent24h ?? 0))
              .map((q) => {
                const positive = (q.changePercent24h ?? 0) >= 0
                return (
                  <div key={q.symbol} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-2 items-center hover:bg-white/[0.02]">
                    <div className="flex items-center gap-1.5">
                      <Shield className="w-3 h-3 text-green-400/60" />
                      <span className="text-xs font-medium text-white">{q.symbol}</span>
                    </div>
                    <span className="text-xs text-white/70 text-right w-20">
                      ${q.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className={cn("text-[11px] text-right w-16 font-medium", positive ? "text-green-400" : "text-red-400")}>
                      {q.changePercent24h !== null ? `${positive ? "+" : ""}${q.changePercent24h.toFixed(2)}%` : "—"}
                    </span>
                    <div className="flex gap-1 w-14 justify-end">
                      <button onClick={() => addToWatchlist(q.symbol)} disabled={addingSymbol === q.symbol} className="p-1 rounded text-white/20 hover:text-green-400 hover:bg-green-400/10 transition-colors disabled:opacity-50">
                        <Plus className="w-3 h-3" />
                      </button>
                      <button onClick={() => onAskTrader(`Analyze ${q.symbol} at $${q.price}. Should I buy?`)} className="text-[9px] px-1.5 py-0.5 rounded text-white/30 hover:text-white/60 hover:bg-white/5 transition-colors">
                        Ask
                      </button>
                    </div>
                  </div>
                )
              })}
          </div>
        </div>
      )}

      {/* Halal info */}
      <div className="flex items-center gap-2 px-3 py-2 bg-green-500/5 border border-green-500/10 rounded-xl">
        <Shield className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
        <p className="text-[10px] text-green-400/70">
          All assets verified Shariah-compliant. Stocks: AAOIFI methodology. Crypto: utility tokens only.
        </p>
      </div>
    </div>
  )
}

// ---------- Sub-components ----------

function IntelSection({
  title, icon, subtitle, entries, filter, color, onAsk, onAdd, addingSymbol,
}: {
  title: string; icon: React.ReactNode; subtitle: string
  entries: IntelEntry[]; filter: string; color: string
  onAsk: (p: string) => void; onAdd: (s: string) => void; addingSymbol: string | null
}) {
  const filtered = entries.filter((e) => !filter || e.symbol.includes(filter))
  if (filtered.length === 0) return null

  return (
    <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
      <div className="px-3 py-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-xs font-medium text-white/70">{title}</h3>
        </div>
        <p className="text-[10px] text-white/25 mt-0.5">{subtitle}</p>
      </div>
      <div className="divide-y divide-white/5">
        {filtered.slice(0, 8).map((entry) => (
          <IntelRow key={entry.symbol} entry={entry} color={color} onAsk={onAsk} onAdd={onAdd} addingSymbol={addingSymbol} />
        ))}
      </div>
    </div>
  )
}

function IntelRow({
  entry, color, onAsk, onAdd, addingSymbol,
}: {
  entry: IntelEntry; color: string
  onAsk: (p: string) => void; onAdd: (s: string) => void; addingSymbol: string | null
}) {
  const d = entry.data
  const positive = (d.change24hPct ?? 0) >= 0
  const signalColors: Record<string, string> = {
    strong_buy: "text-green-400 bg-green-400/10",
    buy: "text-green-300 bg-green-300/10",
    hold: "text-yellow-400 bg-yellow-400/10",
    sell: "text-red-300 bg-red-300/10",
    strong_sell: "text-red-400 bg-red-400/10",
  }
  const signalLabels: Record<string, string> = {
    strong_buy: "STRONG BUY",
    buy: "BUY",
    hold: "HOLD",
    sell: "SELL",
    strong_sell: "STRONG SELL",
  }

  const tags = entry.tags.split(",").filter(Boolean)

  return (
    <div className="px-3 py-2 flex items-center gap-2">
      {/* Score badge */}
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold flex-shrink-0"
        style={{
          backgroundColor: entry.score >= 65 ? "rgba(0,214,143,0.15)" : entry.score >= 40 ? "rgba(255,184,0,0.15)" : "rgba(255,75,75,0.15)",
          color: entry.score >= 65 ? "#00D68F" : entry.score >= 40 ? "#FFB800" : "#FF4B4B",
        }}
      >
        {entry.score}
      </div>

      {/* Symbol + info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-white">{entry.symbol}</span>
          <span className={cn("text-[8px] font-bold px-1.5 py-0.5 rounded", signalColors[entry.signal] || "text-white/40 bg-white/5")}>
            {signalLabels[entry.signal] || entry.signal}
          </span>
          <span className="text-[8px] px-1 py-0.5 rounded font-medium" style={{ backgroundColor: entry.assetType === "crypto" ? "#FFB80015" : `${color}15`, color: entry.assetType === "crypto" ? "#FFB800" : color }}>
            {entry.assetType}
          </span>
        </div>
        <div className="flex gap-1.5 mt-0.5 flex-wrap">
          {tags.slice(0, 3).map((tag) => (
            <span key={tag} className="text-[8px] text-white/20 bg-white/5 px-1 py-0.5 rounded">
              {tag.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      </div>

      {/* Price */}
      <div className="text-right flex-shrink-0">
        <p className="text-xs text-white/70">${d.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        {d.change24hPct !== null && (
          <p className={cn("text-[10px]", positive ? "text-green-400" : "text-red-400")}>
            {positive ? "+" : ""}{d.change24hPct.toFixed(2)}%
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button onClick={() => onAdd(entry.symbol)} disabled={addingSymbol === entry.symbol} className="p-1 rounded text-white/15 hover:text-green-400 hover:bg-green-400/10 transition-colors disabled:opacity-50">
          <Plus className="w-3 h-3" />
        </button>
        <button
          onClick={() => onAsk(`Deep analysis on ${entry.symbol}: score ${entry.score}/100, signal ${entry.signal}. Price $${d.price}. ${d.recommendations ? `Analysts: ${d.recommendations.strongBuy} strong buy, ${d.recommendations.buy} buy, ${d.recommendations.hold} hold, ${d.recommendations.sell} sell.` : ""} ${d.metrics?.peRatio ? `P/E: ${d.metrics.peRatio.toFixed(1)}` : ""} ${d.position52w !== null ? `52w position: ${d.position52w.toFixed(0)}%` : ""}. Should I buy?`)}
          className="text-[9px] px-1.5 py-0.5 rounded text-white/25 hover:text-white/60 hover:bg-white/5 transition-colors"
        >
          Ask
        </button>
      </div>
    </div>
  )
}
