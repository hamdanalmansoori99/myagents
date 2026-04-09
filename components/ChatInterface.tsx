"use client"

import { useChat } from "ai/react"
import { useRef, useEffect } from "react"
import { Send, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AgentSlug } from "@/lib/types"
import { AGENT_COLORS, AGENT_PERSONALITIES } from "@/lib/types"
import { AGENT_CHARACTERS } from "@/components/agents"

interface ChatInterfaceProps {
  slug: AgentSlug
  initialMessages?: { role: "user" | "assistant"; content: string }[]
}

export default function ChatInterface({ slug, initialMessages }: ChatInterfaceProps) {
  const color = AGENT_COLORS[slug]
  const personality = AGENT_PERSONALITIES[slug]
  const Character = AGENT_CHARACTERS[slug]
  const scrollRef = useRef<HTMLDivElement>(null)

  const { messages, input, handleInputChange, handleSubmit, isLoading, error } =
    useChat({
      api: `/api/agents/${slug}/chat`,
      initialMessages: initialMessages?.map((m, i) => ({
        id: `init-${i}`,
        role: m.role,
        content: m.content,
      })),
    })

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-4"
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <Character variant="profile" className="opacity-20" />
            <p className="text-white/20 text-sm italic">
              {personality.chatEmptyStateText}
            </p>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "animate-slide-up max-w-[85%]",
              message.role === "user" ? "ml-auto" : "mr-auto"
            )}
          >
            <div className={cn(
              "flex items-start gap-2",
              message.role === "user" && "flex-row-reverse"
            )}>
              {message.role === "assistant" && (
                <div className="flex-shrink-0 mt-1">
                  <Character variant="avatar" />
                </div>
              )}
              <div
                className={cn(
                  message.role === "user"
                    ? "chat-bubble-user"
                    : "chat-bubble-assistant"
                )}
                style={
                  message.role === "assistant"
                    ? { borderLeftColor: color, borderLeftWidth: "2px" }
                    : {}
                }
              >
                <p className="text-sm whitespace-pre-wrap leading-relaxed">
                  {message.content}
                </p>
              </div>
            </div>
          </div>
        ))}

        {isLoading && messages[messages.length - 1]?.role === "user" && (
          <div className="mr-auto">
            <div className="flex items-start gap-2">
              <div className="flex-shrink-0 mt-1">
                <Character variant="avatar" />
              </div>
              <div
                className="chat-bubble-assistant"
                style={{ borderLeftColor: color, borderLeftWidth: "2px" }}
              >
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: color, animationDelay: "0ms" }} />
                  <div className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: color, animationDelay: "150ms" }} />
                  <div className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: color, animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="mx-4 mb-2 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-lg">
          <p className="text-xs text-red-400">
            Error: {error.message || "Something went wrong"}
          </p>
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-white/5"
      >
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={handleInputChange}
            placeholder={personality.chatPlaceholder}
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/20 transition-colors"
            disabled={isLoading}
            autoFocus
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className={cn(
              "p-2.5 rounded-xl transition-all",
              input.trim() && !isLoading
                ? "text-white"
                : "bg-white/5 text-white/20 cursor-not-allowed"
            )}
            style={
              input.trim() && !isLoading
                ? {
                    background: `linear-gradient(135deg, ${personality.gradientFrom}30, ${personality.gradientTo}30)`,
                    color,
                  }
                : {}
            }
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
