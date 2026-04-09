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
import { fetchFullScholarData } from "@/lib/blackboard"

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

    const settings = await prisma.userSettings.findFirst()
    const bbCookie = (settings?.preferences as any)?.bbCookie as string | undefined

    let prompt: string
    let assignmentCount = 0
    let tasksCreated = 0
    let materialCount = 0

    if (bbCookie) {
      const data = await fetchFullScholarData(bbCookie)

      if (!data) {
        await updateAgentStatus(agent.id, "alert")
        await createLog(agent.id, "cron_scholar_auth_expired", {
          message: "Blackboard session expired. Update cookie in Settings.",
        })
        return NextResponse.json({ success: false, error: "Blackboard session expired" })
      }

      // Cache everything to DB
      const now = new Date()
      async function upsertCache(dataType: string, courseId: string | null, data: any, fetchedAt: Date) {
        const existing = await prisma.scholarCache.findFirst({ where: { dataType, courseId } })
        if (existing) {
          await prisma.scholarCache.update({ where: { id: existing.id }, data: { data, fetchedAt } })
        } else {
          await prisma.scholarCache.create({ data: { dataType, courseId, data, fetchedAt } })
        }
      }
      await Promise.all([
        upsertCache("courses", null, data.courses, now),
        upsertCache("assignments", null, data.assignments, now),
        upsertCache("materials", null, data.materialSummaries, now),
        ...Object.entries(data.courseContents).map(([cid, contents]) =>
          upsertCache("contents", cid, contents, now)
        ),
      ])

      assignmentCount = data.assignments.length
      materialCount = data.materialSummaries.length

      const upcoming = data.assignments.filter((a) => a.status === "upcoming")
      const overdue = data.assignments.filter((a) => a.status === "overdue")

      // Build comprehensive morning briefing prompt
      prompt = `Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.\n\n`
      prompt += `## Hamdan's Courses\n${data.courses.map((c) => `- ${c.name}`).join("\n")}\n\n`
      prompt += `## Assignments & Deadlines\n${JSON.stringify(data.assignments, null, 2)}\n\n`

      if (data.materialSummaries.length > 0) {
        prompt += `## Recently Posted Study Materials\n`
        for (const m of data.materialSummaries.slice(0, 8)) {
          prompt += `### ${m.title} (${m.courseName})\n${m.textPreview.substring(0, 800)}\n\n`
        }
      }

      prompt += `\nThere are ${upcoming.length} upcoming and ${overdue.length} overdue items.\n`
      prompt += `${materialCount} study materials were found across all courses.\n\n`
      prompt += `Create a prioritized morning briefing:\n`
      prompt += `1. What needs immediate attention today\n`
      prompt += `2. Upcoming deadlines this week\n`
      prompt += `3. New study materials to review\n`
      prompt += `4. Recommended study plan for the next 3 days\n`
      prompt += `5. Key takeaways from new materials (if any)\n`

      // Create tasks for upcoming deadlines
      for (const assignment of upcoming.slice(0, 5)) {
        const dueStr = assignment.dueDate
          ? new Date(assignment.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })
          : "No date"
        await createTask(agent.id, {
          title: `${assignment.name} — Due ${dueStr}`,
          description: `Course: ${assignment.courseName} | Points: ${assignment.pointsPossible}`,
          priority: "normal",
        })
        tasksCreated++
      }

      for (const assignment of overdue) {
        await createTask(agent.id, {
          title: `OVERDUE: ${assignment.name}`,
          description: `Course: ${assignment.courseName} | Was due: ${assignment.dueDate}`,
          priority: "urgent",
        })
        tasksCreated++
      }
    } else {
      prompt = `No Blackboard connection is configured yet. Let the user know they need to add their Blackboard session cookie in Settings to get real assignment data.`
    }

    const summary = await generateResponse(agent.systemPrompt, prompt)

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
      materialsFound: materialCount,
      tasksCreated,
      source: bbCookie ? "blackboard_full_crawl" : "no_connection",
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
