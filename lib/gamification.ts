import { prisma } from "@/lib/prisma"
import { XP_PER_LEVEL, MAX_LEVEL } from "@/lib/types"
import { createLog } from "@/lib/agents"

export function calculateLevel(xp: number): number {
  return Math.min(Math.floor(xp / XP_PER_LEVEL) + 1, MAX_LEVEL)
}

export function getXPProgress(xp: number): {
  current: number
  needed: number
  progress: number
  level: number
} {
  const level = calculateLevel(xp)
  const xpIntoLevel = xp % XP_PER_LEVEL
  return {
    current: xpIntoLevel,
    needed: XP_PER_LEVEL,
    progress: xpIntoLevel / XP_PER_LEVEL,
    level,
  }
}

export async function awardXP(
  agentId: string,
  amount: number,
  reason: string
): Promise<{ newXP: number; newLevel: number; leveledUp: boolean }> {
  const agent = await prisma.agent.findUnique({ where: { id: agentId } })
  if (!agent) throw new Error(`Agent ${agentId} not found`)

  const oldLevel = agent.level
  const newXP = agent.xp + amount
  const newLevel = calculateLevel(newXP)

  await prisma.agent.update({
    where: { id: agentId },
    data: { xp: newXP, level: newLevel },
  })

  await createLog(agentId, "xp_awarded", {
    amount,
    reason,
    newXP,
    newLevel,
  })

  return {
    newXP,
    newLevel,
    leveledUp: newLevel > oldLevel,
  }
}
