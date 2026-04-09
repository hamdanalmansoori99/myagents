"use client"

import { useChat } from "ai/react"
import { useRef, useEffect, useState, useCallback } from "react"
import { Send, Loader2, ImagePlus, X } from "lucide-react"
import ReactMarkdown from "react-markdown"
import { cn } from "@/lib/utils"
import type { AgentSlug } from "@/lib/types"
import { AGENT_COLORS, AGENT_PERSONALITIES } from "@/lib/types"
import { AGENT_CHARACTERS } from "@/components/agents"

interface ChatInterfaceProps {
  slug: AgentSlug
  initialMessages?: { role: "user" | "assistant"; content: string }[]
  contextPrompt?: string | null
  onContextUsed?: () => void
}

export default function ChatInterface({
  slug,
  initialMessages,
  contextPrompt,
  onContextUsed,
}: ChatInterfaceProps) {
  const color = AGENT_COLORS[slug]
  const personality = AGENT_PERSONALITIES[slug]
  const Character = AGENT_CHARACTERS[slug]
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageData, setImageData] = useState<string | null>(null)
  // Track which message IDs had images attached (client-side only)
  const [imageMessages, setImageMessages] = useState<Record<string, string>>({})

  const {
    messages,
    input,
    setInput,
    handleInputChange,
    handleSubmit: formSubmit,
    append,
    isLoading,
    error,
  } = useChat({
    api: `/api/agents/${slug}/chat`,
    initialMessages: initialMessages?.map((m, i) => ({
      id: `init-${i}`,
      role: m.role,
      content: m.content,
    })),
  })

  // Pre-fill input when contextPrompt changes
  useEffect(() => {
    if (contextPrompt) {
      setInput(contextPrompt)
      onContextUsed?.()
    }
  }, [contextPrompt, setInput, onContextUsed])

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith("image/")) return

    const reader = new FileReader()
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string
      setImagePreview(dataUrl)
      setImageData(dataUrl)
    }
    reader.readAsDataURL(file)
    e.target.value = ""
  }

  function clearImage() {
    setImagePreview(null)
    setImageData(null)
  }

  // Map pending image keys to real message IDs after messages update
  useEffect(() => {
    setImageMessages((prev) => {
      const updated = { ...prev }
      let changed = false
      for (const key of Object.keys(updated)) {
        if (key.startsWith("pending-")) {
          const idx = parseInt(key.split("-")[1])
          const msg = messages[idx]
          if (msg && msg.role === "user") {
            updated[msg.id] = updated[key]
            delete updated[key]
            changed = true
          }
        }
      }
      return changed ? updated : prev
    })
  }, [messages])

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      const hasText = input.trim().length > 0
      const hasImage = !!imageData

      if (!hasText && !hasImage) return

      if (hasImage) {
        // Use append() to send message + image body directly — no form timing issues
        const text = hasText ? input.trim() : "Solve this / answer the questions in this image."
        const capturedImage = imageData!

        // Track image for display
        const nextIdx = messages.length
        setImageMessages((prev) => ({ ...prev, [`pending-${nextIdx}`]: capturedImage }))

        setInput("")
        clearImage()

        // append sends the message and triggers the API call
        // body merges into the request alongside messages
        await append(
          { role: "user", content: text },
          { body: { imageUrl: capturedImage } }
        )
      } else {
        // Normal text-only submit via form handler
        formSubmit(e)
      }
    },
    [input, imageData, messages.length, append, formSubmit, setInput]
  )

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
            <div
              className={cn(
                "flex items-start gap-2",
                message.role === "user" && "flex-row-reverse"
              )}
            >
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
                {/* Show image if this message had one attached */}
                {imageMessages[message.id] && (
                  <img
                    src={imageMessages[message.id]}
                    alt="Uploaded screenshot"
                    className="max-w-[240px] rounded-lg mb-2 border border-white/10"
                  />
                )}
                {message.role === "assistant" ? (
                  <div className="prose prose-invert prose-sm max-w-none chat-prose">
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">
                    {message.content}
                  </p>
                )}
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
                  <div
                    className="w-1.5 h-1.5 rounded-full animate-bounce"
                    style={{ backgroundColor: color, animationDelay: "0ms" }}
                  />
                  <div
                    className="w-1.5 h-1.5 rounded-full animate-bounce"
                    style={{ backgroundColor: color, animationDelay: "150ms" }}
                  />
                  <div
                    className="w-1.5 h-1.5 rounded-full animate-bounce"
                    style={{ backgroundColor: color, animationDelay: "300ms" }}
                  />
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

      {/* Image preview */}
      {imagePreview && (
        <div className="mx-4 mb-2">
          <div className="relative inline-block">
            <img
              src={imagePreview}
              alt="Upload preview"
              className="max-h-32 rounded-lg border border-white/10"
            />
            <button
              onClick={clearImage}
              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-400 transition-colors"
            >
              <X className="w-3 h-3 text-white" />
            </button>
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-white/5">
        <div className="flex items-center gap-2">
          {/* Image upload — Scholar only */}
          {slug === "scholar" && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "p-2.5 rounded-xl transition-all bg-white/5 hover:bg-white/10",
                  imageData ? "ring-1" : ""
                )}
                style={imageData ? { color, outlineColor: color } : { color: "rgba(255,255,255,0.3)" }}
                title="Upload screenshot"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
            </>
          )}
          <input
            value={input}
            onChange={handleInputChange}
            placeholder={imageData ? "Ask about this image..." : personality.chatPlaceholder}
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/20 transition-colors"
            disabled={isLoading}
            autoFocus
          />
          <button
            type="submit"
            disabled={isLoading || (!input.trim() && !imageData)}
            className={cn(
              "p-2.5 rounded-xl transition-all",
              (input.trim() || imageData) && !isLoading
                ? "text-white"
                : "bg-white/5 text-white/20 cursor-not-allowed"
            )}
            style={
              (input.trim() || imageData) && !isLoading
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
