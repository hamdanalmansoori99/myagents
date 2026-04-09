import { prisma } from "@/lib/prisma"
import type { AgentStatus, ChatMessage, AgentWithStats } from "@/lib/types"

const MAX_MESSAGES = 50

export async function getAgents(): Promise<AgentWithStats[]> {
  const agents = await prisma.agent.findMany({
    include: {
      _count: {
        select: { tasks: true, conversations: true },
      },
    },
    orderBy: { createdAt: "asc" },
  })
  return agents as unknown as AgentWithStats[]
}

export async function getAgentBySlug(slug: string) {
  return prisma.agent.findUnique({ where: { slug } })
}

export async function getOrCreateConversation(agentId: string) {
  const existing = await prisma.conversation.findFirst({
    where: { agentId },
    orderBy: { updatedAt: "desc" },
  })

  if (existing) return existing

  return prisma.conversation.create({
    data: { agentId, messages: [] },
  })
}

export async function getConversationMessages(
  conversationId: string
): Promise<ChatMessage[]> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  })
  if (!conversation) return []
  return conversation.messages as unknown as ChatMessage[]
}

export async function appendMessage(
  conversationId: string,
  message: ChatMessage
): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  })
  if (!conversation) return

  const messages = conversation.messages as unknown as ChatMessage[]
  messages.push(message)

  // Trim to last MAX_MESSAGES
  const trimmed = messages.slice(-MAX_MESSAGES)

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { messages: trimmed as unknown as any },
  })
}

export async function updateAgentStatus(
  agentId: string,
  status: AgentStatus
): Promise<void> {
  await prisma.agent.update({
    where: { id: agentId },
    data: { status },
  })
}

export async function getTasks(agentId: string, status?: string) {
  return prisma.task.findMany({
    where: {
      agentId,
      ...(status ? { status } : {}),
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function createTask(
  agentId: string,
  data: { title: string; description?: string; priority?: string }
) {
  return prisma.task.create({
    data: {
      agentId,
      title: data.title,
      description: data.description,
      priority: data.priority || "normal",
    },
  })
}

export async function completeTask(taskId: string, result?: object) {
  return prisma.task.update({
    where: { id: taskId },
    data: {
      status: "completed",
      completedAt: new Date(),
      result: result as any,
    },
  })
}

export async function createLog(
  agentId: string,
  action: string,
  details?: object
): Promise<void> {
  await prisma.agentLog.create({
    data: {
      agentId,
      action,
      details: details as any,
    },
  })
}

export async function getRecentLogs(agentId: string, limit: number = 20) {
  return prisma.agentLog.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    take: limit,
  })
}
