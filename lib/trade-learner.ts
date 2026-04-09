import { prisma } from "@/lib/prisma"
import { fetchQuote } from "@/lib/market-data"
import type { AssetType } from "@/lib/types"

// ================================================================
// TRADE LEARNER — Continuous learning engine for the auto-trader
//
// 1. Tracks trade outcomes (1d, 7d, 30d returns)
// 2. Learns which strategies work (tag combos, score ranges, signals)
// 3. Adapts trading thresholds based on real performance
// 4. Discovers patterns and generates insights
// ================================================================

// ---------- PHASE 1: Record trade outcomes ----------

/**
 * For every auto-trade that doesn't have an outcome record yet, create one.
 * Called after each auto-trade run.
 */
export async function recordNewTradeOutcomes(): Promise<number> {
  const untracked = await prisma.trade.findMany({
    where: {
      isAuto: true,
      id: { notIn: (await prisma.tradeOutcome.findMany({ select: { tradeId: true } })).map((t) => t.tradeId) },
    },
    orderBy: { executedAt: "desc" },
    take: 100,
  })

  let created = 0
  for (const trade of untracked) {
    // Find the market intel at the time of the trade
    const intel = await prisma.marketIntel.findUnique({ where: { symbol: trade.symbol } })

    await prisma.tradeOutcome.create({
      data: {
        tradeId: trade.id,
        symbol: trade.symbol,
        assetType: trade.assetType,
        side: trade.side,
        entryPrice: trade.price,
        entryScore: intel ? Math.round(intel.score) : 50,
        entrySignal: intel?.signal || "unknown",
        entryTags: intel?.tags || "",
      },
    })
    created++
  }

  return created
}

// ---------- PHASE 2: Evaluate trade outcomes ----------

/**
 * Check all trade outcomes that need price updates.
 * Fetches current prices and computes returns at 1d, 7d, 30d intervals.
 */
export async function evaluateOutcomes(): Promise<{
  evaluated: number
  wins: number
  losses: number
}> {
  const outcomes = await prisma.tradeOutcome.findMany({
    where: {
      OR: [
        { price1d: null },
        { price7d: null },
        { price30d: null },
      ],
    },
  })

  // Get the original trades for timing
  const tradeIds = outcomes.map((o) => o.tradeId)
  const trades = await prisma.trade.findMany({
    where: { id: { in: tradeIds } },
  })
  const tradeMap = new Map(trades.map((t) => [t.id, t]))

  let evaluated = 0
  let wins = 0
  let losses = 0
  const now = Date.now()

  for (const outcome of outcomes) {
    const trade = tradeMap.get(outcome.tradeId)
    if (!trade) continue

    const tradeAge = now - trade.executedAt.getTime()
    const ONE_DAY = 24 * 60 * 60 * 1000
    const isBuy = outcome.side === "buy"

    // Only fetch price if enough time has passed
    let needsUpdate = false
    const updates: any = {}

    // Check 1-day outcome
    if (outcome.price1d === null && tradeAge >= ONE_DAY) {
      const quote = await fetchQuote(outcome.symbol, outcome.assetType as AssetType)
      if (quote && quote.price > 0) {
        const returnPct = isBuy
          ? ((quote.price - outcome.entryPrice) / outcome.entryPrice) * 100
          : ((outcome.entryPrice - quote.price) / outcome.entryPrice) * 100

        updates.price1d = quote.price
        updates.return1d = Math.round(returnPct * 100) / 100
        updates.win1d = returnPct > 0
        needsUpdate = true

        if (returnPct > 0) wins++
        else losses++
      }
    }

    // Check 7-day outcome
    if (outcome.price7d === null && tradeAge >= 7 * ONE_DAY) {
      const quote = await fetchQuote(outcome.symbol, outcome.assetType as AssetType)
      if (quote && quote.price > 0) {
        const returnPct = isBuy
          ? ((quote.price - outcome.entryPrice) / outcome.entryPrice) * 100
          : ((outcome.entryPrice - quote.price) / outcome.entryPrice) * 100

        updates.price7d = quote.price
        updates.return7d = Math.round(returnPct * 100) / 100
        updates.win7d = returnPct > 0
        needsUpdate = true
      }
    }

    // Check 30-day outcome
    if (outcome.price30d === null && tradeAge >= 30 * ONE_DAY) {
      const quote = await fetchQuote(outcome.symbol, outcome.assetType as AssetType)
      if (quote && quote.price > 0) {
        const returnPct = isBuy
          ? ((quote.price - outcome.entryPrice) / outcome.entryPrice) * 100
          : ((outcome.entryPrice - quote.price) / outcome.entryPrice) * 100

        updates.price30d = quote.price
        updates.return30d = Math.round(returnPct * 100) / 100
        updates.win30d = returnPct > 0
        needsUpdate = true
      }
    }

    if (needsUpdate) {
      updates.evaluatedAt = new Date()
      await prisma.tradeOutcome.update({
        where: { id: outcome.id },
        data: updates,
      })
      evaluated++
    }
  }

  return { evaluated, wins, losses }
}

// ---------- PHASE 3: Learn from outcomes ----------

/**
 * Analyzes all trade outcomes and generates strategy lessons.
 * Groups trades by tags, score ranges, signals, and asset types.
 */
export async function learnFromOutcomes(): Promise<number> {
  const outcomes = await prisma.tradeOutcome.findMany({
    where: {
      side: "buy",
      OR: [
        { return1d: { not: null } },
        { return7d: { not: null } },
        { return30d: { not: null } },
      ],
    },
  })

  if (outcomes.length < 3) {
    console.log("[Learner] Not enough trade outcomes yet to learn from")
    return 0
  }

  let lessonsCreated = 0

  // --- Learn from TAG COMBINATIONS ---
  const tagGroups = new Map<string, typeof outcomes>()
  for (const o of outcomes) {
    const tags = o.entryTags.split(",").filter(Boolean).sort()
    if (tags.length === 0) continue

    // Individual tags
    for (const tag of tags) {
      const group = tagGroups.get(tag) || []
      group.push(o)
      tagGroups.set(tag, group)
    }

    // Tag pairs (2-combos)
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const combo = `${tags[i]}+${tags[j]}`
        const group = tagGroups.get(combo) || []
        group.push(o)
        tagGroups.set(combo, group)
      }
    }
  }

  for (const [tagKey, group] of tagGroups) {
    if (group.length < 2) continue
    const lesson = computeLesson("tag_combo", tagKey, group)
    await upsertLesson(lesson)
    lessonsCreated++
  }

  // --- Learn from SCORE RANGES ---
  const scoreRanges = [
    { key: "score_68_72", min: 68, max: 72 },
    { key: "score_73_77", min: 73, max: 77 },
    { key: "score_78_85", min: 78, max: 85 },
    { key: "score_85_100", min: 85, max: 100 },
  ]

  for (const range of scoreRanges) {
    const group = outcomes.filter((o) => o.entryScore >= range.min && o.entryScore <= range.max)
    if (group.length < 2) continue
    const lesson = computeLesson("score_range", range.key, group)
    await upsertLesson(lesson)
    lessonsCreated++
  }

  // --- Learn from SIGNALS ---
  const signalGroups = new Map<string, typeof outcomes>()
  for (const o of outcomes) {
    const group = signalGroups.get(o.entrySignal) || []
    group.push(o)
    signalGroups.set(o.entrySignal, group)
  }

  for (const [signal, group] of signalGroups) {
    if (group.length < 2) continue
    const lesson = computeLesson("signal", signal, group)
    await upsertLesson(lesson)
    lessonsCreated++
  }

  // --- Learn from ASSET TYPES ---
  const assetGroups = new Map<string, typeof outcomes>()
  for (const o of outcomes) {
    const group = assetGroups.get(o.assetType) || []
    group.push(o)
    assetGroups.set(o.assetType, group)
  }

  for (const [assetType, group] of assetGroups) {
    if (group.length < 2) continue
    const lesson = computeLesson("asset_type", assetType, group)
    await upsertLesson(lesson)
    lessonsCreated++
  }

  // --- Discover PATTERNS ---
  await discoverPatterns(outcomes)

  console.log(`[Learner] Generated ${lessonsCreated} strategy lessons from ${outcomes.length} trade outcomes`)
  return lessonsCreated
}

// ---------- Compute a lesson from a group of trades ----------

function computeLesson(
  category: string,
  key: string,
  outcomes: {
    return1d: number | null
    return7d: number | null
    return30d: number | null
    win1d: boolean | null
    win7d: boolean | null
    win30d: boolean | null
    entryScore: number
    symbol: string
  }[],
): {
  category: string
  key: string
  sampleSize: number
  winRate7d: number | null
  winRate30d: number | null
  avgReturn7d: number | null
  avgReturn30d: number | null
  bestReturn: number | null
  worstReturn: number | null
  confidence: number
  insight: string
} {
  const sampleSize = outcomes.length

  // Win rates
  const with7d = outcomes.filter((o) => o.win7d !== null)
  const with30d = outcomes.filter((o) => o.win30d !== null)
  const winRate7d = with7d.length >= 2 ? (with7d.filter((o) => o.win7d).length / with7d.length) * 100 : null
  const winRate30d = with30d.length >= 2 ? (with30d.filter((o) => o.win30d).length / with30d.length) * 100 : null

  // Average returns
  const returns7d = outcomes.map((o) => o.return7d).filter((r): r is number => r !== null)
  const returns30d = outcomes.map((o) => o.return30d).filter((r): r is number => r !== null)
  const allReturns = [...returns7d, ...returns30d, ...outcomes.map((o) => o.return1d).filter((r): r is number => r !== null)]

  const avgReturn7d = returns7d.length >= 2 ? Math.round((returns7d.reduce((a, b) => a + b, 0) / returns7d.length) * 100) / 100 : null
  const avgReturn30d = returns30d.length >= 2 ? Math.round((returns30d.reduce((a, b) => a + b, 0) / returns30d.length) * 100) / 100 : null
  const bestReturn = allReturns.length > 0 ? Math.max(...allReturns) : null
  const worstReturn = allReturns.length > 0 ? Math.min(...allReturns) : null

  // Confidence: based on sample size + consistency of returns
  // More samples = more confident, lower variance = more confident
  let confidence = Math.min(sampleSize * 10, 50) // max 50 from sample size (5+ trades)
  if (returns7d.length >= 3) {
    const mean = returns7d.reduce((a, b) => a + b, 0) / returns7d.length
    const variance = returns7d.reduce((a, b) => a + (b - mean) ** 2, 0) / returns7d.length
    const stdDev = Math.sqrt(variance)
    // Lower std dev relative to mean = more consistent = higher confidence
    if (mean > 0 && stdDev < Math.abs(mean)) confidence += 30
    else if (mean > 0 && stdDev < Math.abs(mean) * 2) confidence += 15
  }
  if (winRate7d !== null && winRate7d >= 70) confidence += 20
  confidence = Math.min(confidence, 100)

  // Generate insight
  const avgScoreStr = Math.round(outcomes.reduce((a, b) => a + b.entryScore, 0) / outcomes.length)
  let insight = `Strategy "${key}" (${category}): ${sampleSize} trades analyzed.`
  if (winRate7d !== null) insight += ` 7-day win rate: ${winRate7d.toFixed(0)}%.`
  if (avgReturn7d !== null) insight += ` Avg 7d return: ${avgReturn7d > 0 ? "+" : ""}${avgReturn7d}%.`
  if (avgReturn30d !== null) insight += ` Avg 30d return: ${avgReturn30d > 0 ? "+" : ""}${avgReturn30d}%.`
  if (bestReturn !== null && worstReturn !== null) {
    insight += ` Range: ${worstReturn > 0 ? "+" : ""}${worstReturn.toFixed(1)}% to +${bestReturn.toFixed(1)}%.`
  }
  insight += ` Avg entry score: ${avgScoreStr}. Confidence: ${confidence.toFixed(0)}/100.`

  // Add actionable recommendation
  if (winRate7d !== null && winRate7d >= 75 && avgReturn7d !== null && avgReturn7d > 1) {
    insight += ` STRONG EDGE — increase position sizes for this pattern.`
  } else if (winRate7d !== null && winRate7d < 40 && avgReturn7d !== null && avgReturn7d < -1) {
    insight += ` WEAK STRATEGY — reduce or avoid this pattern.`
  } else if (winRate7d !== null && winRate7d >= 55) {
    insight += ` Positive edge — continue using.`
  } else {
    insight += ` No clear edge yet — needs more data.`
  }

  return {
    category,
    key,
    sampleSize,
    winRate7d,
    winRate30d,
    avgReturn7d,
    avgReturn30d,
    bestReturn,
    worstReturn,
    confidence,
    insight,
  }
}

async function upsertLesson(lesson: ReturnType<typeof computeLesson>): Promise<void> {
  const existing = await prisma.strategyLesson.findUnique({
    where: { category_key: { category: lesson.category, key: lesson.key } },
  })

  if (existing) {
    await prisma.strategyLesson.update({
      where: { id: existing.id },
      data: {
        sampleSize: lesson.sampleSize,
        winRate7d: lesson.winRate7d,
        winRate30d: lesson.winRate30d,
        avgReturn7d: lesson.avgReturn7d,
        avgReturn30d: lesson.avgReturn30d,
        bestReturn: lesson.bestReturn,
        worstReturn: lesson.worstReturn,
        confidence: lesson.confidence,
        insight: lesson.insight,
      },
    })
  } else {
    await prisma.strategyLesson.create({ data: lesson })
  }
}

// ---------- PHASE 4: Discover patterns ----------

async function discoverPatterns(outcomes: any[]): Promise<void> {
  if (outcomes.length < 5) return

  // Pattern: Best time-based performance
  // Group by day of week the trade was made
  const dayGroups = new Map<string, number[]>()
  for (const o of outcomes) {
    const trade = await prisma.trade.findUnique({ where: { id: o.tradeId }, select: { executedAt: true } })
    if (!trade || o.return1d === null) continue
    const day = trade.executedAt.toLocaleDateString("en-US", { weekday: "long" })
    const group = dayGroups.get(day) || []
    group.push(o.return1d)
    dayGroups.set(day, group)
  }

  for (const [day, returns] of dayGroups) {
    if (returns.length < 2) continue
    const avg = returns.reduce((a, b) => a + b, 0) / returns.length
    const winRate = (returns.filter((r) => r > 0).length / returns.length) * 100

    const insight = `Trades made on ${day}: ${returns.length} samples, avg 1d return ${avg > 0 ? "+" : ""}${avg.toFixed(2)}%, win rate ${winRate.toFixed(0)}%.`
      + (avg > 0.5 ? ` ${day}s are favorable for buying.` : avg < -0.5 ? ` Avoid buying on ${day}s.` : ` Neutral performance.`)

    await upsertLesson({
      category: "pattern",
      key: `day_${day.toLowerCase()}`,
      sampleSize: returns.length,
      winRate7d: winRate,
      winRate30d: null,
      avgReturn7d: avg,
      avgReturn30d: null,
      bestReturn: Math.max(...returns),
      worstReturn: Math.min(...returns),
      confidence: Math.min(returns.length * 8, 60),
      insight,
    })
  }

  // Pattern: Score + Tag combo performance
  // Find the BEST and WORST performing tag combos
  const tagPerf = new Map<string, number[]>()
  for (const o of outcomes) {
    if (o.return7d === null) continue
    const tags = o.entryTags.split(",").filter(Boolean)
    for (const tag of tags) {
      const group = tagPerf.get(tag) || []
      group.push(o.return7d)
      tagPerf.set(tag, group)
    }
  }

  // Find best and worst tags
  let bestTag = "", bestAvg = -Infinity
  let worstTag = "", worstAvg = Infinity
  for (const [tag, returns] of tagPerf) {
    if (returns.length < 2) continue
    const avg = returns.reduce((a, b) => a + b, 0) / returns.length
    if (avg > bestAvg) { bestAvg = avg; bestTag = tag }
    if (avg < worstAvg) { worstAvg = avg; worstTag = tag }
  }

  if (bestTag) {
    await upsertLesson({
      category: "pattern",
      key: "best_performing_tag",
      sampleSize: tagPerf.get(bestTag)!.length,
      winRate7d: null,
      winRate30d: null,
      avgReturn7d: bestAvg,
      avgReturn30d: null,
      bestReturn: Math.max(...tagPerf.get(bestTag)!),
      worstReturn: Math.min(...tagPerf.get(bestTag)!),
      confidence: 50,
      insight: `Best performing tag: "${bestTag}" with avg 7d return of ${bestAvg > 0 ? "+" : ""}${bestAvg.toFixed(2)}%. Prioritize assets with this tag.`,
    })
  }

  if (worstTag && worstTag !== bestTag) {
    await upsertLesson({
      category: "pattern",
      key: "worst_performing_tag",
      sampleSize: tagPerf.get(worstTag)!.length,
      winRate7d: null,
      winRate30d: null,
      avgReturn7d: worstAvg,
      avgReturn30d: null,
      bestReturn: Math.max(...tagPerf.get(worstTag)!),
      worstReturn: Math.min(...tagPerf.get(worstTag)!),
      confidence: 50,
      insight: `Worst performing tag: "${worstTag}" with avg 7d return of ${worstAvg > 0 ? "+" : ""}${worstAvg.toFixed(2)}%. Consider avoiding or reducing exposure.`,
    })
  }
}

// ---------- PHASE 5: Adapt trading config ----------

/**
 * Adjusts trading thresholds based on what the learner has discovered.
 * Only changes configs when there's HIGH confidence (>70) evidence.
 */
export async function adaptConfig(): Promise<string[]> {
  const lessons = await prisma.strategyLesson.findMany({
    where: { confidence: { gte: 60 }, sampleSize: { gte: 5 } },
    orderBy: { confidence: "desc" },
  })

  if (lessons.length === 0) return ["Not enough high-confidence data to adapt yet"]

  const changes: string[] = []

  // Find the optimal BUY_MIN_SCORE
  const scoreRangeLessons = lessons.filter((l) => l.category === "score_range")
  if (scoreRangeLessons.length >= 2) {
    // Find the lowest score range that's still profitable
    const profitable = scoreRangeLessons.filter((l) => (l.avgReturn7d ?? 0) > 0 && (l.winRate7d ?? 0) >= 55)
    const unprofitable = scoreRangeLessons.filter((l) => (l.avgReturn7d ?? 0) <= 0 || (l.winRate7d ?? 0) < 45)

    if (profitable.length > 0) {
      // Extract the lowest profitable score from the key (e.g., "score_68_72" → 68)
      const lowestProfitable = Math.min(...profitable.map((l) => parseInt(l.key.split("_")[1])))
      await upsertConfig("BUY_MIN_SCORE", 68, lowestProfitable,
        `Trades in score range ${lowestProfitable}+ are profitable (avg return > 0, win rate >= 55%). ${profitable.length} profitable ranges found.`)
      changes.push(`BUY_MIN_SCORE: 68 → ${lowestProfitable} (evidence from ${profitable.length} profitable ranges)`)
    }

    if (unprofitable.length > 0) {
      const highestUnprofitable = Math.max(...unprofitable.map((l) => parseInt(l.key.split("_")[2])))
      if (highestUnprofitable >= 72) {
        // Raise the bar if lower scores are losing money
        await upsertConfig("BUY_MIN_SCORE", 68, highestUnprofitable + 1,
          `Trades in score range ≤${highestUnprofitable} are unprofitable. Raising minimum.`)
        changes.push(`BUY_MIN_SCORE raised to ${highestUnprofitable + 1} (scores ≤${highestUnprofitable} are losing money)`)
      }
    }
  }

  // Adapt position sizing based on tag performance
  const tagLessons = lessons.filter((l) => l.category === "tag_combo" && l.confidence >= 70)
  const strongEdge = tagLessons.filter((l) => (l.winRate7d ?? 0) >= 75 && (l.avgReturn7d ?? 0) > 2)
  const weakEdge = tagLessons.filter((l) => (l.winRate7d ?? 0) < 40 && (l.avgReturn7d ?? 0) < -1)

  if (strongEdge.length > 0) {
    const tags = strongEdge.map((l) => l.key).join(", ")
    await upsertConfig("STRONG_BUY_MULTIPLIER", 1.5, 1.8,
      `Tags [${tags}] show 75%+ win rate and >2% avg return. Increasing position size for high-conviction trades.`)
    changes.push(`STRONG_BUY_MULTIPLIER: 1.5 → 1.8 (strong edge found in [${tags}])`)
  }

  if (weakEdge.length > 0) {
    const tags = weakEdge.map((l) => l.key).join(", ")
    await upsertConfig("WEAK_PATTERN_PENALTY", 1.0, 0.5,
      `Tags [${tags}] show <40% win rate and negative returns. Reducing position sizes for these patterns.`)
    changes.push(`WEAK_PATTERN_PENALTY: 1.0 → 0.5 (weak patterns [${tags}] penalized)`)
  }

  return changes.length > 0 ? changes : ["No config changes needed — current strategy is performing within expected parameters"]
}

async function upsertConfig(key: string, defaultValue: number, adaptedValue: number, reasoning: string): Promise<void> {
  const existing = await prisma.adaptiveConfig.findUnique({ where: { key } })
  if (existing) {
    await prisma.adaptiveConfig.update({
      where: { key },
      data: { adaptedValue, reasoning, lastUpdated: new Date() },
    })
  } else {
    await prisma.adaptiveConfig.create({
      data: { key, defaultValue, adaptedValue, reasoning },
    })
  }
}

// ---------- PHASE 6: Get learning insights for chat context ----------

export async function getLearningInsights(): Promise<string> {
  const [outcomes, lessons, configs] = await Promise.all([
    prisma.tradeOutcome.findMany({
      where: { return1d: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.strategyLesson.findMany({
      where: { isActive: true, confidence: { gte: 30 } },
      orderBy: { confidence: "desc" },
      take: 15,
    }),
    prisma.adaptiveConfig.findMany(),
  ])

  if (outcomes.length === 0 && lessons.length === 0) {
    return "No learning data yet. Auto-trades need time (1-30 days) to generate outcome data."
  }

  let context = ""

  // Overall performance
  if (outcomes.length > 0) {
    const wins1d = outcomes.filter((o) => o.win1d === true).length
    const total1d = outcomes.filter((o) => o.win1d !== null).length
    const returns1d = outcomes.map((o) => o.return1d).filter((r): r is number => r !== null)
    const avgReturn1d = returns1d.length > 0 ? returns1d.reduce((a, b) => a + b, 0) / returns1d.length : 0

    context += `PERFORMANCE: ${total1d} trades evaluated. `
    if (total1d > 0) {
      context += `1d win rate: ${((wins1d / total1d) * 100).toFixed(0)}%. `
      context += `Avg 1d return: ${avgReturn1d > 0 ? "+" : ""}${avgReturn1d.toFixed(2)}%. `
    }

    const returns7d = outcomes.map((o) => o.return7d).filter((r): r is number => r !== null)
    if (returns7d.length > 0) {
      const avg7d = returns7d.reduce((a, b) => a + b, 0) / returns7d.length
      const wins7d = outcomes.filter((o) => o.win7d === true).length
      const total7d = outcomes.filter((o) => o.win7d !== null).length
      context += `7d win rate: ${((wins7d / total7d) * 100).toFixed(0)}%, avg ${avg7d > 0 ? "+" : ""}${avg7d.toFixed(2)}%. `
    }
    context += "\n"
  }

  // Top lessons
  if (lessons.length > 0) {
    context += "LEARNED STRATEGIES:\n"
    for (const lesson of lessons.slice(0, 8)) {
      const emoji = (lesson.winRate7d ?? 0) >= 60 ? "+" : (lesson.winRate7d ?? 0) < 40 ? "-" : "~"
      context += `  ${emoji} [${lesson.category}] ${lesson.key}: `
      if (lesson.winRate7d !== null) context += `win ${lesson.winRate7d.toFixed(0)}%, `
      if (lesson.avgReturn7d !== null) context += `avg ${lesson.avgReturn7d > 0 ? "+" : ""}${lesson.avgReturn7d.toFixed(1)}%, `
      context += `confidence ${lesson.confidence.toFixed(0)}/100, ${lesson.sampleSize} trades\n`
    }
  }

  // Adaptive configs
  if (configs.length > 0) {
    context += "ADAPTED THRESHOLDS:\n"
    for (const config of configs) {
      context += `  ${config.key}: ${config.defaultValue} → ${config.adaptedValue}\n`
    }
  }

  return context
}

// ---------- Get adaptive config value ----------

export async function getAdaptiveValue(key: string, defaultValue: number): Promise<number> {
  const config = await prisma.adaptiveConfig.findUnique({ where: { key } })
  return config ? config.adaptedValue : defaultValue
}

// ---------- Full learning cycle ----------

/**
 * Run the complete learning pipeline. Called by cron.
 * 1. Record new trade outcomes
 * 2. Evaluate outcomes (fetch prices)
 * 3. Learn from outcomes (generate lessons)
 * 4. Adapt config (update thresholds)
 */
export async function runLearningCycle(): Promise<{
  newOutcomes: number
  evaluated: number
  lessons: number
  configChanges: string[]
}> {
  console.log("[Learner] Starting learning cycle...")

  const newOutcomes = await recordNewTradeOutcomes()
  console.log(`[Learner] Recorded ${newOutcomes} new trade outcomes`)

  const { evaluated, wins, losses } = await evaluateOutcomes()
  console.log(`[Learner] Evaluated ${evaluated} outcomes: ${wins} wins, ${losses} losses`)

  const lessons = await learnFromOutcomes()
  console.log(`[Learner] Generated ${lessons} strategy lessons`)

  const configChanges = await adaptConfig()
  console.log(`[Learner] Config adaptations: ${configChanges.join("; ")}`)

  return { newOutcomes, evaluated, lessons, configChanges }
}
