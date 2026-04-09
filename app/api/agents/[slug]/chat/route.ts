import { NextRequest } from "next/server"
import { streamChat } from "@/lib/claude"
import {
  getAgentBySlug,
  getOrCreateConversation,
  getConversationMessages,
  appendMessage,
  updateAgentStatus,
  createLog,
} from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS, type ChatMessage } from "@/lib/types"
import { buildScholarContext } from "@/lib/scholar-context"
import { buildTraderContext } from "@/lib/trader-context"
import type { CoreMessage, ImagePart, TextPart } from "ai"

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { slug } = params
    const agent = await getAgentBySlug(slug)
    if (!agent) {
      return new Response(JSON.stringify({ error: "Agent not found" }), {
        status: 404,
      })
    }

    const body = await request.json()
    const clientMessages = body.messages || []
    const latestUserMessage = clientMessages[clientMessages.length - 1]
    // Extra image data passed from ChatInterface via useChat body option
    const imageUrl = body.imageUrl as string | undefined

    if (!latestUserMessage || latestUserMessage.role !== "user") {
      return new Response(JSON.stringify({ error: "No user message" }), {
        status: 400,
      })
    }

    // Set agent to working
    await updateAgentStatus(agent.id, "working")

    // Get or create conversation, load server-side history
    const conversation = await getOrCreateConversation(agent.id)
    const history = await getConversationMessages(conversation.id)

    // Save user message to DB (text only — images are ephemeral)
    const userMsg: ChatMessage = {
      role: "user",
      content: latestUserMessage.content,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, userMsg)

    // Build messages for Claude from server-side history
    const messagesForClaude: CoreMessage[] = history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }))

    // Build the latest user message — multimodal if image is present
    if (imageUrl) {
      const parts: (TextPart | ImagePart)[] = [
        {
          type: "image" as const,
          image: imageUrl,
        },
        {
          type: "text" as const,
          text: latestUserMessage.content || "Look at this image and solve it.",
        },
      ]
      messagesForClaude.push({ role: "user", content: parts })
    } else {
      messagesForClaude.push({
        role: "user" as const,
        content: latestUserMessage.content,
      })
    }

    // Stream response
    // For Scholar: inject real cached Blackboard data into system prompt
    let systemPrompt = agent.systemPrompt
    if (slug === "scholar") {
      const context = await buildScholarContext()
      if (context) {
        systemPrompt = `${agent.systemPrompt}\n\n${context}`
      }
    }
    if (slug === "trader") {
      const context = await buildTraderContext()
      if (context) {
        systemPrompt = `${agent.systemPrompt}\n\n${context}`
      }
    }

    const result = streamChat(systemPrompt, messagesForClaude)

    // Award XP immediately
    awardXP(agent.id, XP_REWARDS.interaction, "chat_interaction").catch(
      console.error
    )

    // Save assistant response after stream completes
    result.then(async (streamResult) => {
      const text = await streamResult.text
      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: text,
        timestamp: new Date().toISOString(),
      }
      await appendMessage(conversation.id, assistantMsg)
      await updateAgentStatus(agent.id, "idle")
      await createLog(agent.id, "chat_response", {
        messageLength: text.length,
        hasImage: !!imageUrl,
      })
    }).catch(async (error) => {
      console.error("Stream error:", error)
      await updateAgentStatus(agent.id, "idle")
    })

    return (await result).toDataStreamResponse()
  } catch (error) {
    console.error("Chat error:", error)
    return new Response(JSON.stringify({ error: "Chat failed" }), {
      status: 500,
    })
  }
}
