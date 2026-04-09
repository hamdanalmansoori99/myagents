import { NextRequest, NextResponse } from "next/server"
import { isHalal, getAllHalalSymbols } from "@/lib/halal-filter"
import { detectAssetType } from "@/lib/market-data"

// GET: Check if a symbol is halal, or get the full whitelist
export async function GET(request: NextRequest) {
  try {
    const listParam = request.nextUrl.searchParams.get("list")

    // Return full whitelist
    if (listParam === "true") {
      const all = getAllHalalSymbols()
      return NextResponse.json(all)
    }

    // Check specific symbol
    const symbol = request.nextUrl.searchParams.get("symbol")
    if (!symbol) {
      return NextResponse.json(
        { error: "Provide ?symbol=AAPL or ?list=true" },
        { status: 400 }
      )
    }

    const upper = symbol.toUpperCase()
    const typeParam = request.nextUrl.searchParams.get("type") as "stock" | "crypto" | null
    const assetType = typeParam ?? detectAssetType(upper)
    const result = isHalal(upper, assetType)

    return NextResponse.json({
      symbol: upper,
      assetType,
      ...result,
    })
  } catch (error) {
    console.error("Halal check error:", error)
    return NextResponse.json({ error: "Failed to check halal status" }, { status: 500 })
  }
}
