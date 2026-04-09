"use client"

import { useState } from "react"
import type { AgentSlug, ScholarTab } from "@/lib/types"
import { AGENT_COLORS } from "@/lib/types"
import ChatInterface from "@/components/ChatInterface"
import HomeworkTab from "./HomeworkTab"
import StudyMaterialsTab from "./StudyMaterialsTab"
import BriefingTab from "./BriefingTab"
import { MessageSquare, BookOpen, FileText, Newspaper } from "lucide-react"

interface ScholarDashboardProps {
  slug: AgentSlug
  initialMessages: { role: "user" | "assistant"; content: string }[]
}

const TABS: { id: ScholarTab; label: string; icon: typeof MessageSquare }[] = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "homework", label: "Homework", icon: BookOpen },
  { id: "materials", label: "Materials", icon: FileText },
  { id: "briefing", label: "Briefing", icon: Newspaper },
]

export default function ScholarDashboard({
  slug,
  initialMessages,
}: ScholarDashboardProps) {
  const [activeTab, setActiveTab] = useState<ScholarTab>("chat")
  const [chatContext, setChatContext] = useState<string | null>(null)
  const color = AGENT_COLORS[slug]

  function askScholar(prompt: string) {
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
        {activeTab === "homework" && (
          <HomeworkTab color={color} onAskScholar={askScholar} />
        )}
        {activeTab === "materials" && (
          <StudyMaterialsTab color={color} onAskScholar={askScholar} />
        )}
        {activeTab === "briefing" && (
          <BriefingTab color={color} />
        )}
      </div>
    </div>
  )
}
