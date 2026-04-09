import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getAgentBySlug, getTasks, createTask, createLog } from "@/lib/agents"
import { awardXP } from "@/lib/gamification"
import { XP_REWARDS } from "@/lib/types"

const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
})

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const agent = await getAgentBySlug(params.slug)
    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    const status = request.nextUrl.searchParams.get("status") || undefined
    const tasks = await getTasks(agent.id, status)
    return NextResponse.json(tasks)
  } catch (error) {
    console.error("Failed to fetch tasks:", error)
    return NextResponse.json(
      { error: "Failed to fetch tasks" },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const agent = await getAgentBySlug(params.slug)
    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    const body = await request.json()
    const parsed = createTaskSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task data", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const task = await createTask(agent.id, parsed.data)
    await awardXP(agent.id, XP_REWARDS.task_created, "task_created")
    await createLog(agent.id, "task_created", { taskId: task.id, title: task.title })

    return NextResponse.json(task, { status: 201 })
  } catch (error) {
    console.error("Failed to create task:", error)
    return NextResponse.json(
      { error: "Failed to create task" },
      { status: 500 }
    )
  }
}
