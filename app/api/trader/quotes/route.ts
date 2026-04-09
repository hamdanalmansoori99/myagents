import { NextRequest, NextResponse } from "next/server"
import { fetchBatchQuotes, detectAssetType } from "@/lib/market-data"

// GET: Fetch batch quotes for given symbols
export async function GET(request: NextRequest) {
  try {
    const symbolsParam = request.nextUrl.searchParams.get("symbols")
    if (!symbolsParam) {
      return NextResponse.json({ error: "Provide ?symbols=AAPL,BTC,ETH" }, { status: 400 })
    }

    const symbols = symbolsParam
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((symbol) => ({ symbol, assetType: detectAssetType(symbol) }))

    if (symbols.length === 0) {
      return NextResponse.json({ quotes: [] })
    }

    if (symbols.length > 30) {
      return NextResponse.json({ error: "Maximum 30 symbols per request." }, { status: 400 })
    }

    const quotes = await fetchBatchQuotes(symbols)
    return NextResponse.json({ quotes })
  } catch (error) {
    console.error("Quotes fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch quotes" }, { status: 500 })
  }
}
