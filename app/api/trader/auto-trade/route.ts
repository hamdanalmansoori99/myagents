import { NextResponse } from "next/server"
import { runAutoTrader } from "@/lib/auto-trader"

// POST: Trigger auto-trade cycle
export async function POST() {
  try {
    const result = await runAutoTrader()
    return NextResponse.json(result)
  } catch (error) {
    console.error("Auto-trader error:", error)
    return NextResponse.json(
      { error: "Auto-trading failed", details: String(error) },
      { status: 500 }
    )
  }
}
