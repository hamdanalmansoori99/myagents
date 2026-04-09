"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Circle,
  Loader2,
  CheckCircle2,
  XCircle,
  Plus,
  ChevronDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { formatRelativeTime } from "@/lib/utils"
import type { TaskStatus, TaskPriority } from "@/lib/types"

interface Task {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  createdAt: string
  completedAt: string | null
}

const statusIcons: Record<TaskStatus, React.ComponentType<{ className?: string }>> = {
  pending: Circle,
  in_progress: Loader2,
  completed: CheckCircle2,
  failed: XCircle,
}

const statusColors: Record<TaskStatus, string> = {
  pending: "text-yellow-400",
  in_progress: "text-blue-400",
  completed: "text-emerald-400",
  failed: "text-red-400",
}

const priorityColors: Record<TaskPriority, string> = {
  low: "text-white/30",
  normal: "text-white/50",
  high: "text-orange-400",
  urgent: "text-red-400",
}

interface TaskListProps {
  slug: string
  agentColor: string
}

export default function TaskList({ slug, agentColor }: TaskListProps) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState("")
  const [priority, setPriority] = useState<TaskPriority>("normal")
  const [loading, setLoading] = useState(false)

  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch(`/api/agents/${slug}/tasks`)
      if (res.ok) {
        const data = await res.json()
        setTasks(data)
      }
    } catch (e) {
      console.error("Failed to fetch tasks:", e)
    }
  }, [slug])

  useEffect(() => {
    fetchTasks()
    const interval = setInterval(fetchTasks, 30000)
    return () => clearInterval(interval)
  }, [fetchTasks])

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    setLoading(true)
    try {
      const res = await fetch(`/api/agents/${slug}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), priority }),
      })
      if (res.ok) {
        setTitle("")
        setPriority("normal")
        setShowForm(false)
        await fetchTasks()
      }
    } catch (e) {
      console.error("Failed to create task:", e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-white/70">Tasks</h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg hover:bg-white/5 transition-colors"
          style={{ color: agentColor }}
        >
          <Plus className="w-3 h-3" />
          New
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreateTask}
          className="mb-3 p-3 bg-white/5 rounded-xl space-y-2"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/20"
            autoFocus
          />
          <div className="flex items-center gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white/70 focus:outline-none"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button
              type="submit"
              disabled={loading || !title.trim()}
              className="ml-auto text-xs px-3 py-1 rounded-lg transition-colors disabled:opacity-50"
              style={{ backgroundColor: `${agentColor}20`, color: agentColor }}
            >
              {loading ? "Adding..." : "Add Task"}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-1">
        {tasks.length === 0 && (
          <p className="text-xs text-white/20 text-center py-4">No tasks yet</p>
        )}
        {tasks.map((task) => {
          const StatusIcon = statusIcons[task.status] || Circle
          return (
            <div
              key={task.id}
              className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5 transition-colors"
            >
              <StatusIcon
                className={cn(
                  "w-4 h-4 flex-shrink-0",
                  statusColors[task.status],
                  task.status === "in_progress" && "animate-spin"
                )}
              />
              <div className="flex-1 min-w-0">
                <p
                  className={cn(
                    "text-sm truncate",
                    task.status === "completed"
                      ? "text-white/30 line-through"
                      : "text-white/80"
                  )}
                >
                  {task.title}
                </p>
              </div>
              <span
                className={cn(
                  "text-[10px] font-medium uppercase",
                  priorityColors[task.priority]
                )}
              >
                {task.priority !== "normal" && task.priority}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
