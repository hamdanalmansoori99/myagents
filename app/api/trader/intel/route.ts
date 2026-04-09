import { NextRequest, NextResponse } from "next/server"
import { getMarketIntelSummary, runQuickCryptoScan, runFullMarketScan, scanProgress as liveScanProgress } from "@/lib/market-intelligence"

// Track background scan state
let scanInProgress = false
let scanStatus: "idle" | "scanning" | "done" = "idle"

// GET: Fetch cached market intelligence + scan status
export async function GET() {
  try {
    const summary = await getMarketIntelSummary()
    return NextResponse.json({
      ...summary,
      scanStatus: {
        status: scanStatus,
        stocks: liveScanProgress.stocks,
        cryptos: liveScanProgress.cryptos,
      },
    })
  } catch (error) {
    console.error("Market intel fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch market intelligence" }, { status: 500 })
  }
}

// POST: Trigger market scan
// ?mode=full — scans all 65 stocks + 19 cryptos (runs in background, ~5 min)
// ?mode=crypto — quick crypto-only scan (fast, returns inline)
// default — crypto-only scan
export async function POST(request: NextRequest) {
  try {
    const mode = request.nextUrl.searchParams.get("mode") || "crypto"

    if (mode === "full") {
      if (scanInProgress) {
        return NextResponse.json({
          status: "already_scanning",
          stocks: liveScanProgress.stocks,
          cryptos: liveScanProgress.cryptos,
        })
      }

      // Fire-and-forget: start full scan in background
      scanInProgress = true
      scanStatus = "scanning"

      // Don't await — let it run in background
      runFullMarketScan()
        .then((result) => {
          scanStatus = "done"
          console.log(`[Market Intel] Full scan complete: ${result.stocksScanned} stocks + ${result.cryptosScanned} cryptos`)
        })
        .catch((err) => {
          console.error("[Market Intel] Full scan failed:", err)
          scanStatus = "done"
        })
        .finally(() => {
          scanInProgress = false
        })

      return NextResponse.json({ status: "scan_started", message: "Full market scan started. Poll GET for results." })
    }

    // Default: quick crypto scan (returns inline)
    const scanned = await runQuickCryptoScan()
    const summary = await getMarketIntelSummary()
    return NextResponse.json({ scanned, ...summary })
  } catch (error) {
    console.error("Crypto scan error:", error)
    return NextResponse.json({ error: "Scan failed" }, { status: 500 })
  }
}
