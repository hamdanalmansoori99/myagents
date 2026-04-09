import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { generateResponse } from "@/lib/claude"
import {
  getOrCreateConversation,
  appendMessage,
  createLog,
  updateAgentStatus,
} from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS, type ChatMessage } from "@/lib/types"
import type { ScholarAssignment, ScholarMaterial } from "@/lib/types"

// GET: Fetch the latest cron-generated briefing
export async function GET() {
  const agent = await prisma.agent.findUnique({ where: { slug: "scholar" } })
  if (!agent) return NextResponse.json({ briefing: null })

  // Find the latest cron_scholar log
  const log = await prisma.agentLog.findFirst({
    where: { agentId: agent.id, action: "cron_scholar" },
    orderBy: { createdAt: "desc" },
  })
  if (!log) return NextResponse.json({ briefing: null })

  // Find conversation and locate the briefing message
  const conversation = await prisma.conversation.findFirst({
    where: { agentId: agent.id },
    orderBy: { updatedAt: "desc" },
  })
  if (!conversation) return NextResponse.json({ briefing: null })

  const messages = conversation.messages as { role: string; content: string; timestamp: string }[]
  const logTime = log.createdAt.getTime()

  // Find the assistant message closest to the cron log time
  const assistantMsgs = messages
    .filter((m) => m.role === "assistant" && m.timestamp)
    .map((m) => ({ ...m, gap: Math.abs(new Date(m.timestamp).getTime() - logTime) }))
    .sort((a, b) => a.gap - b.gap)

  // Accept if within 5 minutes, otherwise fall back to latest assistant message
  let briefingMsg: { content: string } | null = null
  if (assistantMsgs.length > 0 && assistantMsgs[0].gap < 300_000) {
    briefingMsg = assistantMsgs[0]
  } else {
    // Fallback: the most recent assistant message that's long enough to be a briefing (>200 chars)
    const fallback = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.content.length > 200)
    if (fallback) briefingMsg = fallback
  }

  return NextResponse.json({
    briefing: briefingMsg?.content ?? null,
    generatedAt: log.createdAt.toISOString(),
    details: log.details,
  })
}

// POST: Generate a new briefing from cached data (no Blackboard re-fetch)
export async function POST() {
  const agent = await prisma.agent.findUnique({ where: { slug: "scholar" } })
  if (!agent) return NextResponse.json({ error: "Scholar agent not found" }, { status: 404 })

  await updateAgentStatus(agent.id, "working")

  // Read cached data
  const [coursesRow, assignmentsRow, materialsRow] = await Promise.all([
    prisma.scholarCache.findFirst({ where: { dataType: "courses", courseId: null } }),
    prisma.scholarCache.findFirst({ where: { dataType: "assignments", courseId: null } }),
    prisma.scholarCache.findFirst({ where: { dataType: "materials", courseId: null } }),
  ])

  const courses = (coursesRow?.data ?? []) as unknown as { id: string; name: string }[]
  const assignments = (assignmentsRow?.data ?? []) as unknown as ScholarAssignment[]
  const materials = (materialsRow?.data ?? []) as unknown as ScholarMaterial[]

  if (courses.length === 0 && assignments.length === 0) {
    await updateAgentStatus(agent.id, "idle")
    return NextResponse.json({
      error: "No cached data. Sync from Blackboard first (Homework tab → Refresh).",
    }, { status: 400 })
  }

  const upcoming = assignments.filter((a) => a.status === "upcoming")
  const overdue = assignments.filter((a) => a.status === "overdue")

  // Build prompt — same structure as the cron
  let prompt = `Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.\n\n`
  prompt += `## Hamdan's Courses\n${courses.map((c) => `- ${c.name}`).join("\n")}\n\n`
  prompt += `## Assignments & Deadlines\n${JSON.stringify(assignments, null, 2)}\n\n`

  if (materials.length > 0) {
    prompt += `## Recently Posted Study Materials\n`
    for (const m of materials.slice(0, 8)) {
      prompt += `### ${m.title} (${m.courseName})\n${m.textPreview?.substring(0, 800) ?? ""}\n\n`
    }
  }

  prompt += `\nThere are ${upcoming.length} upcoming and ${overdue.length} overdue items.\n`
  prompt += `${materials.length} study materials were found across all courses.\n\n`
  prompt += `Create a prioritized morning briefing:\n`
  prompt += `1. What needs immediate attention today\n`
  prompt += `2. Upcoming deadlines this week\n`
  prompt += `3. New study materials to review\n`
  prompt += `4. Recommended study plan for the next 3 days\n`
  prompt += `5. Key takeaways from new materials (if any)\n`

  const summary = await generateResponse(agent.systemPrompt, prompt)

  // Save as conversation message
  const conversation = await getOrCreateConversation(agent.id)
  const msg: ChatMessage = {
    role: "assistant",
    content: summary,
    timestamp: new Date().toISOString(),
  }
  await appendMessage(conversation.id, msg)

  await awardXP(agent.id, XP_REWARDS.cron_run, "manual_briefing_refresh")
  await createLog(agent.id, "cron_scholar", {
    assignmentsFound: assignments.length,
    materialsFound: materials.length,
    tasksCreated: 0,
    source: "manual_briefing_refresh",
  })
  await updateAgentStatus(agent.id, "idle")

  return NextResponse.json({
    briefing: summary,
    generatedAt: new Date().toISOString(),
  })
}
