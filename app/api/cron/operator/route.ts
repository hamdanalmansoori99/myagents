import { NextRequest, NextResponse } from "next/server"
import { generateResponse } from "@/lib/claude"
import {
  getAgentBySlug,
  getAgents,
  updateAgentStatus,
  createTask,
  createLog,
  getOrCreateConversation,
  appendMessage,
  getRecentLogs,
} from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS, type ChatMessage } from "@/lib/types"

// MOCK DATA - PHASE 1: Replace with Gmail API / system monitoring
function getMockInboxData() {
  return {
    unreadCount: Math.floor(Math.random() * 15) + 3,
    emails: [
      { from: "professor@university.edu", subject: "Updated Syllabus for CS 301", priority: "high" },
      { from: "study-group@gmail.com", subject: "Meeting tomorrow at 3pm?", priority: "normal" },
      { from: "career-center@university.edu", subject: "Internship Fair Next Week", priority: "normal" },
      { from: "advisor@university.edu", subject: "Registration Deadline Reminder", priority: "high" },
      { from: "github@notifications.com", subject: "PR merged: feature/auth-update", priority: "low" },
    ],
  }
}

function getMockSystemStatus() {
  return {
    agentUptime: "99.8%",
    tasksCompletedToday: Math.floor(Math.random() * 8),
    totalXPToday: Math.floor(Math.random() * 200),
  }
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const agent = await getAgentBySlug("operator")
    if (!agent) {
      return NextResponse.json({ error: "Operator agent not found" }, { status: 500 })
    }

    await updateAgentStatus(agent.id, "working")

    // Gather data from all agents
    const allAgents = await getAgents()
    const agentSummaries = await Promise.all(
      allAgents.map(async (a) => {
        const logs = await getRecentLogs(a.id, 5)
        return {
          name: a.name,
          status: a.status,
          xp: a.xp,
          level: a.level,
          recentActivity: logs.map((l) => l.action),
        }
      })
    )

    const inbox = getMockInboxData()
    const systemStatus = getMockSystemStatus()

    const prompt = `Generate a daily briefing based on the following data:

INBOX:
${JSON.stringify(inbox, null, 2)}

SYSTEM STATUS:
${JSON.stringify(systemStatus, null, 2)}

AGENT STATUS:
${JSON.stringify(agentSummaries, null, 2)}

Structure the briefing as:
1. URGENT items requiring immediate attention
2. Today's priorities
3. Agent updates (what each agent has been doing)
4. Inbox highlights
5. Quick wins for the day`

    const briefing = await generateResponse(agent.systemPrompt, prompt)

    // Save as conversation message
    const conversation = await getOrCreateConversation(agent.id)
    const msg: ChatMessage = {
      role: "assistant",
      content: briefing,
      timestamp: new Date().toISOString(),
    }
    await appendMessage(conversation.id, msg)

    // Create briefing task
    await createTask(agent.id, {
      title: `Daily Briefing — ${new Date().toLocaleDateString()}`,
      description: "Automated daily briefing from scheduled check",
    })

    // Set alert if high-priority emails
    const hasUrgent = inbox.emails.some((e) => e.priority === "high")
    if (hasUrgent) {
      await updateAgentStatus(agent.id, "alert")
    } else {
      await updateAgentStatus(agent.id, "idle")
    }

    await awardXP(agent.id, XP_REWARDS.cron_run, "scheduled_briefing")
    await createLog(agent.id, "cron_operator", {
      unreadEmails: inbox.unreadCount,
      urgentItems: hasUrgent,
    })

    return NextResponse.json({ success: true, briefing })
  } catch (error) {
    console.error("Operator cron error:", error)
    const agent = await getAgentBySlug("operator")
    if (agent) await updateAgentStatus(agent.id, "idle")
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 })
  }
}
