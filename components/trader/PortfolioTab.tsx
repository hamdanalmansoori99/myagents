"use client"

import { useEffect, useState } from "react"
import { RefreshCw, TrendingUp, TrendingDown, DollarSign, ArrowUpRight, ArrowDownRight, Briefcase, Bot, Zap } from "lucide-react"
import type { TraderPortfolio, TraderTrade } from "@/lib/types"
import { cn } from "@/lib/utils"

interface PortfolioTabProps {
  color: string
  onAskTrader: (prompt: string) => void
}

export default function PortfolioTab({ color, onAskTrader }: PortfolioTabProps) {
  const [portfolio, setPortfolio] = useState<TraderPortfolio | null>(null)
  const [trades, setTrades] = useState<TraderTrade[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoTrading, setAutoTrading] = useState(false)
  const [autoTradeResult, setAutoTradeResult] = useState<string | null>(null)

  async function loadData() {
    setLoading(true)
    setError(null)
    try {
      const [portRes, histRes] = await Promise.all([
        fetch("/api/trader/portfolio"),
        fetch("/api/trader/history?limit=10"),
      ])

      if (!portRes.ok) throw new Error("Failed to load portfolio")
      const portData = await portRes.json()
      setPortfolio(portData)

      if (histRes.ok) {
        const histData = await histRes.json()
        setTrades(histData.trades || [])
      }
    } catch (err: any) {
      setError(err.message || "Failed to load portfolio data")
    }
    setLoading(false)
  }

  async function runAutoTrade() {
    setAutoTrading(true)
    setAutoTradeResult(null)
    try {
      const res = await fetch("/api/trader/auto-trade", { method: "POST" })
      if (res.ok) {
        const data = await res.json()
        setAutoTradeResult(data.summary)
        // Refresh portfolio after trades
        await loadData()
      } else {
        setAutoTradeResult("Auto-trade failed. Try again.")
      }
    } catch {
      setAutoTradeResult("Auto-trade error.")
    }
    setAutoTrading(false)
  }

  useEffect(() => { loadData() }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <RefreshCw className="w-5 h-5 animate-spin text-white/20" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4">
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3">
          <p className="text-xs text-red-400">{error}</p>
        </div>
      </div>
    )
  }

  if (!portfolio) return null

  const totalPnlPositive = portfolio.totalPnl >= 0

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Portfolio</h2>
        <button
          onClick={loadData}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
          style={{ color }}
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-white/40 mb-1">
            <DollarSign className="w-3 h-3" />
            Total Value
          </div>
          <p className="text-lg font-bold text-white">
            ${portfolio.totalValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-white/40 mb-1">
            <DollarSign className="w-3 h-3" />
            Cash
          </div>
          <p className="text-lg font-bold text-white">
            ${portfolio.cash.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-white/40 mb-1">
            {totalPnlPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            Total P&L
          </div>
          <p className={cn("text-lg font-bold", totalPnlPositive ? "text-green-400" : "text-red-400")}>
            {totalPnlPositive ? "+" : ""}${portfolio.totalPnl.toFixed(2)}
          </p>
          <p className={cn("text-[10px]", totalPnlPositive ? "text-green-400/60" : "text-red-400/60")}>
            {totalPnlPositive ? "+" : ""}{portfolio.totalPnlPct.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* Positions */}
      {portfolio.positions.length > 0 ? (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
          <div className="px-3 py-2 border-b border-white/5">
            <h3 className="text-xs font-medium text-white/60">
              Open Positions ({portfolio.positions.length})
            </h3>
          </div>
          <div className="divide-y divide-white/5">
            {portfolio.positions.map((pos) => {
              const positive = pos.unrealizedPnl >= 0
              return (
                <div key={pos.id} className="px-3 py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{pos.symbol}</span>
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded-full font-medium"
                        style={{
                          backgroundColor: pos.assetType === "crypto" ? "#FFB80020" : `${color}20`,
                          color: pos.assetType === "crypto" ? "#FFB800" : color,
                        }}
                      >
                        {pos.assetType}
                      </span>
                    </div>
                    <div className="flex gap-3 text-[10px] text-white/30 mt-0.5">
                      <span>{pos.assetType === "crypto" ? pos.shares.toFixed(6) : pos.shares} shares</span>
                      <span>Avg: ${pos.avgCost.toFixed(2)}</span>
                      <span>Now: ${pos.currentPrice.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-white/60">
                      ${pos.marketValue.toFixed(2)}
                    </p>
                    <div className={cn("flex items-center gap-0.5 text-[10px]", positive ? "text-green-400" : "text-red-400")}>
                      {positive ? <ArrowUpRight className="w-2.5 h-2.5" /> : <ArrowDownRight className="w-2.5 h-2.5" />}
                      {positive ? "+" : ""}${pos.unrealizedPnl.toFixed(2)} ({positive ? "+" : ""}{pos.unrealizedPnlPct.toFixed(1)}%)
                    </div>
                  </div>
                  <button
                    onClick={() => onAskTrader(`Analyze my ${pos.symbol} position. I have ${pos.shares} shares at $${pos.avgCost.toFixed(2)} avg. Current price is $${pos.currentPrice.toFixed(2)}. Should I hold, buy more, or sell?`)}
                    className="text-[10px] px-2 py-1 rounded-md bg-white/5 text-white/40 hover:text-white/70 hover:bg-white/10 transition-colors flex-shrink-0"
                  >
                    Ask
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl p-6 text-center">
          <Briefcase className="w-6 h-6 text-white/10 mx-auto mb-2" />
          <p className="text-xs text-white/30">No open positions</p>
          <p className="text-[10px] text-white/20 mt-1">Use the chat to execute your first paper trade</p>
        </div>
      )}

      {/* Allocation Bar */}
      {portfolio.positions.length > 0 && (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3">
          <h3 className="text-xs font-medium text-white/60 mb-2">Allocation</h3>
          <div className="flex rounded-full overflow-hidden h-3 bg-white/5">
            {/* Cash slice */}
            <div
              className="h-full"
              style={{
                width: `${(portfolio.cash / portfolio.totalValue) * 100}%`,
                backgroundColor: "rgba(255,255,255,0.15)",
              }}
              title={`Cash: ${((portfolio.cash / portfolio.totalValue) * 100).toFixed(1)}%`}
            />
            {/* Position slices */}
            {portfolio.positions.map((pos, i) => {
              const pct = (pos.marketValue / portfolio.totalValue) * 100
              const colors = ["#00D68F", "#00C2FF", "#FFB800", "#FF6B6B", "#A78BFA", "#F472B6"]
              return (
                <div
                  key={pos.id}
                  className="h-full"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: colors[i % colors.length],
                  }}
                  title={`${pos.symbol}: ${pct.toFixed(1)}%`}
                />
              )
            })}
          </div>
          <div className="flex flex-wrap gap-3 mt-2">
            <span className="text-[10px] text-white/30 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: "rgba(255,255,255,0.15)" }} />
              Cash {((portfolio.cash / portfolio.totalValue) * 100).toFixed(1)}%
            </span>
            {portfolio.positions.map((pos, i) => {
              const pct = (pos.marketValue / portfolio.totalValue) * 100
              const colors = ["#00D68F", "#00C2FF", "#FFB800", "#FF6B6B", "#A78BFA", "#F472B6"]
              return (
                <span key={pos.id} className="text-[10px] text-white/30 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: colors[i % colors.length] }} />
                  {pos.symbol} {pct.toFixed(1)}%
                </span>
              )
            })}
          </div>
        </div>
      )}

      {/* Auto-Trader */}
      <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4" style={{ color }} />
            <h3 className="text-xs font-medium text-white/70">Auto-Trader</h3>
          </div>
          <button
            onClick={runAutoTrade}
            disabled={autoTrading}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            style={{ backgroundColor: `${color}20`, color }}
          >
            <Zap className={cn("w-3 h-3", autoTrading && "animate-pulse")} />
            {autoTrading ? "Trading..." : "Run Auto-Trader"}
          </button>
        </div>
        <p className="text-[10px] text-white/30">
          Reads market intelligence, buys high-score stocks/crypto, sells weak positions. 15% cash reserve, max 8% per position, 30% crypto cap.
        </p>
        {autoTradeResult && (
          <div className="mt-2 px-2 py-1.5 rounded-lg bg-white/5 border border-white/10">
            <p className="text-[11px] text-white/60">{autoTradeResult}</p>
          </div>
        )}
      </div>

      {/* Quick Trade Buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => onAskTrader("I want to buy a stock. What halal stocks do you recommend right now? Show me your top 3 picks with reasoning.")}
          className="flex-1 text-xs py-2 rounded-lg border transition-colors hover:bg-white/5"
          style={{ borderColor: `${color}40`, color }}
        >
          Buy Recommendation
        </button>
        <button
          onClick={() => onAskTrader("Review my portfolio positions. Which ones should I consider selling and why?")}
          className="flex-1 text-xs py-2 rounded-lg border border-red-500/40 text-red-400 transition-colors hover:bg-red-500/5"
        >
          Sell Recommendation
        </button>
      </div>

      {/* Recent Trades */}
      {trades.length > 0 && (
        <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
          <div className="px-3 py-2 border-b border-white/5">
            <h3 className="text-xs font-medium text-white/60">Recent Trades</h3>
          </div>
          <div className="divide-y divide-white/5">
            {trades.map((trade) => {
              const isBuy = trade.side === "buy"
              const isAuto = (trade as any).isAuto
              const reasoning = (trade as any).reasoning
              return (
                <div key={trade.id} className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "text-[9px] font-bold px-1.5 py-0.5 rounded",
                        isBuy ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                      )}
                    >
                      {trade.side.toUpperCase()}
                    </span>
                    {isAuto && (
                      <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-purple-500/10 text-purple-400">
                        AUTO
                      </span>
                    )}
                    <div className="flex-1">
                      <span className="text-xs text-white">
                        {trade.shares} {trade.symbol}
                      </span>
                      <span className="text-[10px] text-white/30 ml-2">
                        @ ${trade.price.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-white/40">${trade.total.toFixed(2)}</p>
                      {trade.realizedPnl !== null && (
                        <p className={cn("text-[10px]", trade.realizedPnl >= 0 ? "text-green-400" : "text-red-400")}>
                          {trade.realizedPnl >= 0 ? "+" : ""}${trade.realizedPnl.toFixed(2)}
                        </p>
                      )}
                    </div>
                    <span className="text-[9px] text-white/20">
                      {new Date(trade.executedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                  </div>
                  {reasoning && (
                    <p className="text-[9px] text-white/25 mt-1 ml-8 leading-tight">{reasoning}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
