import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

// Single endpoint Railway can hit to run all crons
// Also checks Blackboard cookie health

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const baseUrl = request.nextUrl.origin
  const headers = {
    Authorization: `Bearer ${process.env.CRON_SECRET}`,
    "Content-Type": "application/json",
  }

  // Check Blackboard cookie health first
  let bbHealthy = false
  const settings = await prisma.userSettings.findFirst()
  const bbCookie = (settings?.preferences as any)?.bbCookie

  if (bbCookie) {
    try {
      const res = await fetch(
        `https://blackboard.adu.ac.ae/learn/api/public/v1/users/me`,
        { headers: { Cookie: `BbRouter=${bbCookie}` } }
      )
      bbHealthy = res.ok
    } catch {
      bbHealthy = false
    }

    if (!bbHealthy) {
      // Log alert so Operator picks it up
      const operator = await prisma.agent.findUnique({ where: { slug: "operator" } })
      if (operator) {
        await prisma.agent.update({
          where: { id: operator.id },
          data: { status: "alert" },
        })
        await prisma.agentLog.create({
          data: {
            agentId: operator.id,
            action: "bb_cookie_expired",
            details: {
              message: "Blackboard session expired. Scholar cannot fetch data. Update cookie in Settings.",
              timestamp: new Date().toISOString(),
            },
          },
        })
      }
    }
  }

  // Run scholar and operator crons in parallel
  const results = await Promise.allSettled([
    fetch(`${baseUrl}/api/cron/scholar`, { method: "POST", headers }),
    fetch(`${baseUrl}/api/cron/operator`, { method: "POST", headers }),
  ])

  return NextResponse.json({
    success: true,
    bbHealthy,
    scholar: results[0].status === "fulfilled" ? "ok" : "failed",
    operator: results[1].status === "fulfilled" ? "ok" : "failed",
    timestamp: new Date().toISOString(),
  })
}
