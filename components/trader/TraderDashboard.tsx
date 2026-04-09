"use client"

import { useState } from "react"
import type { AgentSlug, TraderTab } from "@/lib/types"
import { AGENT_COLORS } from "@/lib/types"
import ChatInterface from "@/components/ChatInterface"
import PortfolioTab from "./PortfolioTab"
import WatchlistTab from "./WatchlistTab"
import MarketTab from "./MarketTab"
import { MessageSquare, Briefcase, Eye, BarChart3 } from "lucide-react"

interface TraderDashboardProps {
  slug: AgentSlug
  initialMessages: { role: "user" | "assistant"; content: string }[]
}

const TABS: { id: TraderTab; label: string; icon: typeof MessageSquare }[] = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "portfolio", label: "Portfolio", icon: Briefcase },
  { id: "watchlist", label: "Watchlist", icon: Eye },
  { id: "market", label: "Market", icon: BarChart3 },
]

export default function TraderDashboard({
  slug,
  initialMessages,
}: TraderDashboardProps) {
  const [activeTab, setActiveTab] = useState<TraderTab>("chat")
  const [chatContext, setChatContext] = useState<string | null>(null)
  const color = AGENT_COLORS[slug]

  function askTrader(prompt: string) {
    setChatContext(prompt)
    setActiveTab("chat")
  }

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 200px)" }}>
      {/* Tab bar */}
      <div className="flex border-b border-white/10">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="flex items-center gap-1.5 px-4 py-2.5 text-sm transition-colors relative"
              style={{
                color: isActive ? color : "rgba(255,255,255,0.4)",
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {isActive && (
                <div
                  className="absolute bottom-0 left-0 right-0 h-0.5"
                  style={{ backgroundColor: color }}
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "chat" && (
          <ChatInterface
            slug={slug}
            initialMessages={initialMessages}
            contextPrompt={chatContext}
            onContextUsed={() => setChatContext(null)}
          />
        )}
        {activeTab === "portfolio" && (
          <PortfolioTab color={color} onAskTrader={askTrader} />
        )}
        {activeTab === "watchlist" && (
          <WatchlistTab color={color} onAskTrader={askTrader} />
        )}
        {activeTab === "market" && (
          <MarketTab color={color} onAskTrader={askTrader} />
        )}
      </div>
    </div>
  )
}
