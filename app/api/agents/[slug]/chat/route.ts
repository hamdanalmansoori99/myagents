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

    // Save user message to DB
    const userMsg: ChatMessage = {
      role: "user",
      content: latestUserMessage.content,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, userMsg)

    // Build messages for Claude from server-side history
    const messagesForClaude = [
      ...history.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user" as const, content: latestUserMessage.content },
    ]

    // Stream response
    const result = streamChat(agent.systemPrompt, messagesForClaude)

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
