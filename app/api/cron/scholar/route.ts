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
import { prisma } from "@/lib/prisma"
import { fetchBlackboardData } from "@/lib/blackboard"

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

    // Get Blackboard cookie from user settings
    const settings = await prisma.userSettings.findFirst()
    const bbCookie = (settings?.preferences as any)?.bbCookie as string | undefined

    let prompt: string
    let assignmentCount = 0
    let tasksCreated = 0

    if (bbCookie) {
      // REAL Blackboard data
      const data = await fetchBlackboardData(bbCookie)

      if (!data) {
        await updateAgentStatus(agent.id, "alert")
        await createLog(agent.id, "cron_scholar_auth_expired", {
          message: "Blackboard session expired. Update cookie in Settings.",
        })
        return NextResponse.json({
          success: false,
          error: "Blackboard session expired. Update your cookie in Settings.",
        })
      }

      assignmentCount = data.assignments.length

      const upcoming = data.assignments.filter((a) => a.status === "upcoming")
      const overdue = data.assignments.filter((a) => a.status === "overdue")

      prompt = `Here is REAL data from Hamdan's Blackboard at Abu Dhabi University.\n\n`
      prompt += `**Courses this semester:** ${data.courses.map((c) => c.name).join(", ")}\n\n`
      prompt += `**Assignments & Deadlines:**\n${JSON.stringify(data.assignments, null, 2)}\n\n`
      prompt += `Today is ${new Date().toISOString().split("T")[0]}.\n`
      prompt += `There are ${upcoming.length} upcoming and ${overdue.length} overdue items.\n\n`
      prompt += `Provide a prioritized summary: what's due soonest, anything overdue that needs immediate attention, and a study plan for the next few days.`

      // Create tasks for upcoming deadlines
      for (const assignment of upcoming.slice(0, 5)) {
        const dueStr = assignment.dueDate
          ? new Date(assignment.dueDate).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "No date"
        await createTask(agent.id, {
          title: `${assignment.name} — Due ${dueStr}`,
          description: `Course: ${assignment.courseName} | Points: ${assignment.pointsPossible}`,
          priority: overdue.length > 0 ? "high" : "normal",
        })
        tasksCreated++
      }

      // Create urgent tasks for overdue items
      for (const assignment of overdue) {
        await createTask(agent.id, {
          title: `OVERDUE: ${assignment.name}`,
          description: `Course: ${assignment.courseName} | Was due: ${assignment.dueDate}`,
          priority: "urgent",
        })
        tasksCreated++
      }
    } else {
      // No cookie — fallback message
      prompt = `No Blackboard connection is configured yet. Let the user know they need to add their Blackboard session cookie in Settings to get real assignment data. For now, suggest they check Blackboard manually and share any upcoming deadlines in chat.`
    }

    const summary = await generateResponse(agent.systemPrompt, prompt)

    // Save as conversation message
    const conversation = await getOrCreateConversation(agent.id)
    const msg: ChatMessage = {
      role: "assistant",
      content: summary,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, msg)

    await awardXP(agent.id, XP_REWARDS.cron_run, "scheduled_blackboard_check")
    await createLog(agent.id, "cron_scholar", {
      assignmentsFound: assignmentCount,
      tasksCreated,
      source: bbCookie ? "blackboard_live" : "no_connection",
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
