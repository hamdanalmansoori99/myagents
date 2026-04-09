import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { fetchBatchQuotes, detectAssetType } from "@/lib/market-data"
import { isHalal } from "@/lib/halal-filter"
import type { TraderQuote } from "@/lib/types"

// GET: Fetch watchlist with live prices
export async function GET() {
  try {
    const settings = await prisma.userSettings.findFirst()
    const watchlist = (settings?.watchlist ?? []) as string[]

    if (watchlist.length === 0) {
      return NextResponse.json({ symbols: [], quotes: [] })
    }

    const symbols = watchlist.map((s) => ({
      symbol: s.toUpperCase(),
      assetType: detectAssetType(s),
    }))

    const quotes = await fetchBatchQuotes(symbols)

    return NextResponse.json({ symbols: watchlist, quotes })
  } catch (error) {
    console.error("Watchlist fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch watchlist" }, { status: 500 })
  }
}

// POST: Add symbol to watchlist
export async function POST(request: NextRequest) {
  try {
    const { symbol } = (await request.json()) as { symbol: string }
    if (!symbol) {
      return NextResponse.json({ error: "Symbol required" }, { status: 400 })
    }

    const upper = symbol.toUpperCase()
    const assetType = detectAssetType(upper)

    // Halal check
    const halalCheck = isHalal(upper, assetType)
    if (!halalCheck.halal) {
      return NextResponse.json(
        { error: `Cannot add ${upper}: ${halalCheck.reason}`, halal: false },
        { status: 400 }
      )
    }

    // Get or create settings
    let settings = await prisma.userSettings.findFirst()
    if (!settings) {
      settings = await prisma.userSettings.create({ data: { watchlist: [upper] } })
      return NextResponse.json({ success: true, watchlist: [upper], halal: true })
    }

    const watchlist = (settings.watchlist ?? []) as string[]

    // Check for duplicate
    if (watchlist.map((s) => s.toUpperCase()).includes(upper)) {
      return NextResponse.json({ error: `${upper} is already in your watchlist.` }, { status: 400 })
    }

    const updated = [...watchlist, upper]
    await prisma.userSettings.update({
      where: { id: settings.id },
      data: { watchlist: updated },
    })

    return NextResponse.json({ success: true, watchlist: updated, halal: true })
  } catch (error) {
    console.error("Watchlist add error:", error)
    return NextResponse.json({ error: "Failed to add to watchlist" }, { status: 500 })
  }
}

// DELETE: Remove symbol from watchlist
export async function DELETE(request: NextRequest) {
  try {
    const { symbol } = (await request.json()) as { symbol: string }
    if (!symbol) {
      return NextResponse.json({ error: "Symbol required" }, { status: 400 })
    }

    const upper = symbol.toUpperCase()

    const settings = await prisma.userSettings.findFirst()
    if (!settings) {
      return NextResponse.json({ error: "No settings found" }, { status: 404 })
    }

    const watchlist = (settings.watchlist ?? []) as string[]
    const updated = watchlist.filter((s) => s.toUpperCase() !== upper)

    await prisma.userSettings.update({
      where: { id: settings.id },
      data: { watchlist: updated },
    })

    return NextResponse.json({ success: true, watchlist: updated })
  } catch (error) {
    console.error("Watchlist remove error:", error)
    return NextResponse.json({ error: "Failed to remove from watchlist" }, { status: 500 })
  }
}
