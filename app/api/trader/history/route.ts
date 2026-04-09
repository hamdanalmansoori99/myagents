import { NextRequest, NextResponse } from "next/server"
import { getTradeHistory } from "@/lib/paper-trading"

// GET: Fetch trade history
export async function GET(request: NextRequest) {
  try {
    const limitParam = request.nextUrl.searchParams.get("limit")
    const limit = limitParam ? Math.min(parseInt(limitParam, 10), 200) : 50

    const trades = await getTradeHistory(limit)
    return NextResponse.json({ trades })
  } catch (error) {
    console.error("Trade history error:", error)
    return NextResponse.json({ error: "Failed to fetch trade history" }, { status: 500 })
  }
}
