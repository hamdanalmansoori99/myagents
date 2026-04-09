import { NextRequest, NextResponse } from "next/server"
import { generateResponse } from "@/lib/claude"
import {
  getAgentBySlug,
  updateAgentStatus,
  createTask,
  createLog,
  getOrCreateConversation,
  appendMessage,
} from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS, type ChatMessage } from "@/lib/types"

// MOCK DATA - PHASE 1: Replace with real Blackboard scraping in Phase 3
function getMockAssignments() {
  const now = new Date()
  return [
    {
      course: "CS 301 - Data Structures",
      assignment: "Binary Tree Implementation",
      dueDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "project",
    },
    {
      course: "CS 301 - Data Structures",
      assignment: "Chapter 8 Reading Quiz",
      dueDate: new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "quiz",
    },
    {
      course: "MATH 240 - Linear Algebra",
      assignment: "Problem Set 6: Eigenvalues",
      dueDate: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "homework",
    },
    {
      course: "MATH 240 - Linear Algebra",
      assignment: "Midterm Exam 2",
      dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "exam",
    },
    {
      course: "ENG 102 - Technical Writing",
      assignment: "Research Paper Draft",
      dueDate: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "paper",
    },
    {
      course: "PHYS 201 - Mechanics",
      assignment: "Lab Report: Projectile Motion",
      dueDate: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      type: "lab",
    },
  ]
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const agent = await getAgentBySlug("scholar")
    if (!agent) {
      return NextResponse.json({ error: "Scholar agent not found" }, { status: 500 })
    }

    await updateAgentStatus(agent.id, "working")

    const assignments = getMockAssignments()
    const prompt = `Here are the current assignments and deadlines from Blackboard:\n\n${JSON.stringify(assignments, null, 2)}\n\nPlease provide a prioritized summary of what's due soon, any urgent items, and recommended study plan for the next few days.`

    const summary = await generateResponse(agent.systemPrompt, prompt)

    // Save as conversation message
    const conversation = await getOrCreateConversation(agent.id)
    const msg: ChatMessage = {
      role: "assistant",
      content: summary,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, msg)

    // Create tasks for upcoming deadlines
    for (const assignment of assignments.slice(0, 3)) {
      await createTask(agent.id, {
        title: `${assignment.assignment} — Due ${assignment.dueDate}`,
        description: `Course: ${assignment.course} | Type: ${assignment.type}`,
        priority: assignment.type === "exam" ? "urgent" : "normal",
      })
    }

    await awardXP(agent.id, XP_REWARDS.cron_run, "scheduled_blackboard_check")
    await createLog(agent.id, "cron_scholar", {
      assignmentsFound: assignments.length,
      tasksCreated: 3,
    })
    await updateAgentStatus(agent.id, "idle")

    return NextResponse.json({ success: true, summary })
  } catch (error) {
    console.error("Scholar cron error:", error)
    const agent = await getAgentBySlug("scholar")
    if (agent) await updateAgentStatus(agent.id, "idle")
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 })
  }
}
