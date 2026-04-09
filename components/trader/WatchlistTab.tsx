"use client"

import { useEffect, useState, useRef } from "react"
import { RefreshCw, Plus, X, TrendingUp, TrendingDown, Search, Shield, ShieldAlert, Eye } from "lucide-react"
import type { TraderQuote } from "@/lib/types"
import { cn } from "@/lib/utils"

interface WatchlistTabProps {
  color: string
  onAskTrader: (prompt: string) => void
}

export default function WatchlistTab({ color, onAskTrader }: WatchlistTabProps) {
  const [quotes, setQuotes] = useState<TraderQuote[]>([])
  const [loading, setLoading] = useState(true)
  const [addSymbol, setAddSymbol] = useState("")
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  async function loadWatchlist() {
    try {
      const res = await fetch("/api/trader/watchlist")
      if (!res.ok) throw new Error("Failed to load")
      const data = await res.json()
      setQuotes(data.quotes || [])
      setError(null)
    } catch {
      setError("Failed to load watchlist")
    }
    setLoading(false)
  }

  async function handleAdd() {
    if (!addSymbol.trim()) return
    setAdding(true)
    setAddError(null)

    try {
      const res = await fetch("/api/trader/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: addSymbol.trim() }),
      })
      const data = await res.json()

      if (!res.ok) {
        setAddError(data.error || "Failed to add")
        setAdding(false)
        return
      }

      setAddSymbol("")
      await loadWatchlist()
    } catch {
      setAddError("Network error")
    }
    setAdding(false)
  }

  async function handleRemove(symbol: string) {
    try {
      await fetch("/api/trader/watchlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol }),
      })
      setQuotes((prev) => prev.filter((q) => q.symbol !== symbol))
    } catch {
      // silent
    }
  }

  useEffect(() => {
    loadWatchlist()
    // Auto-refresh every 60s
    intervalRef.current = setInterval(loadWatchlist, 60_000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [])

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
        <h2 className="text-sm font-semibold text-white">Watchlist</h2>
        <button
          onClick={loadWatchlist}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
          style={{ color }}
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </button>
      </div>

      {/* Add Symbol */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/20" />
          <input
            type="text"
            value={addSymbol}
            onChange={(e) => {
              setAddSymbol(e.target.value.toUpperCase())
              setAddError(null)
            }}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            placeholder="Add symbol (e.g. AAPL, BTC)"
            className="w-full pl-8 pr-3 py-2 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-white/20 focus:outline-none focus:border-white/20"
          />
        </div>
        <button
          onClick={handleAdd}
          disabled={adding || !addSymbol.trim()}
          className="flex items-center gap-1 text-xs px-3 py-2 rounded-lg transition-colors disabled:opacity-40"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <Plus className="w-3 h-3" />
          {adding ? "..." : "Add"}
        </button>
      </div>

      {/* Add Error */}
      {addError && (
        <div className="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-lg">
          <ShieldAlert className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
          <p className="text-[11px] text-red-400">{addError}</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3">
          <p className="text-xs text-red-400">{error}</p>
        </div>
      )}

      {/* Watchlist Cards */}
      {quotes.length > 0 ? (
        <div className="space-y-2">
          {quotes.map((quote) => {
            const positive = (quote.changePercent24h ?? 0) >= 0
            return (
              <div
                key={quote.symbol}
                className="bg-white/[0.03] border border-white/5 rounded-xl p-3"
              >
                <div className="flex items-center gap-3">
                  {/* Symbol + type */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{quote.symbol}</span>
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded-full font-medium"
                        style={{
                          backgroundColor: quote.assetType === "crypto" ? "#FFB80020" : `${color}20`,
                          color: quote.assetType === "crypto" ? "#FFB800" : color,
                        }}
                      >
                        {quote.assetType}
                      </span>
                      {quote.isHalal && (
                        <span title="Halal"><Shield className="w-3 h-3 text-green-400" /></span>
                      )}
                    </div>
                    <div className="flex gap-3 text-[10px] text-white/25 mt-0.5">
                      {quote.high24h !== null && <span>H: ${quote.high24h.toFixed(2)}</span>}
                      {quote.low24h !== null && <span>L: ${quote.low24h.toFixed(2)}</span>}
                      {quote.volume !== null && (
                        <span>Vol: {formatVolume(quote.volume)}</span>
                      )}
                    </div>
                  </div>

                  {/* Price + change */}
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">
                      ${quote.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    {quote.changePercent24h !== null && (
                      <div className={cn("flex items-center gap-0.5 text-[10px] justify-end", positive ? "text-green-400" : "text-red-400")}>
                        {positive ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                        {positive ? "+" : ""}{quote.changePercent24h.toFixed(2)}%
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onAskTrader(`Tell me about ${quote.symbol}. Current price is $${quote.price}. What's the outlook? Should I buy?`)}
                      className="text-[10px] px-2 py-1 rounded-md bg-white/5 text-white/40 hover:text-white/70 hover:bg-white/10 transition-colors"
                    >
                      Ask
                    </button>
                    <button
                      onClick={() => handleRemove(quote.symbol)}
                      className="p-1 rounded-md text-white/20 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-white/20">
          <Eye className="w-8 h-8 mb-2" />
          <p className="text-sm">Watchlist is empty</p>
          <p className="text-xs mt-1">Add halal stocks and cryptos to track</p>
        </div>
      )}

      {/* Auto-refresh indicator */}
      <p className="text-[9px] text-white/15 text-center">
        Auto-refreshes every 60 seconds
      </p>
    </div>
  )
}

function formatVolume(vol: number): string {
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(1)}B`
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(1)}M`
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`
  return vol.toFixed(0)
}
