import { createAnthropic } from "@ai-sdk/anthropic"
import { streamText, type CoreMessage } from "ai"
import Anthropic from "@anthropic-ai/sdk"

// AI SDK provider for streaming chat
const anthropicProvider = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

export const anthropicModel = anthropicProvider("claude-sonnet-4-20250514")

// Direct SDK client for non-streaming cron jobs
export const anthropicClient = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

export function streamChat(systemPrompt: string, messages: CoreMessage[]) {
  // Check if any message has image content — give more tokens for detailed answers
  const hasImages = messages.some(
    (m) => Array.isArray(m.content) && m.content.some((p: any) => p.type === "image")
  )

  return streamText({
    model: anthropicModel,
    system: systemPrompt,
    messages,
    maxTokens: hasImages ? 4096 : 2048,
  })
}

export async function generateResponse(
  systemPrompt: string,
  prompt: string
): Promise<string> {
  const response = await anthropicClient.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2048,
    system: systemPrompt,
    messages: [{ role: "user", content: prompt }],
  })

  const block = response.content[0]
  if (block.type === "text") {
    return block.text
  }
  return ""
}
