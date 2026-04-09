import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"

const updateSettingsSchema = z.object({
  watchlist: z.array(z.string()).optional(),
  blackboardConfig: z.any().optional(),
  preferences: z.any().optional(),
})

export async function GET() {
  try {
    let settings = await prisma.userSettings.findFirst()
    if (!settings) {
      settings = await prisma.userSettings.create({
        data: {
          watchlist: [],
          blackboardConfig: {},
          preferences: {},
        },
      })
    }
    return NextResponse.json(settings)
  } catch (error) {
    console.error("Failed to fetch settings:", error)
    return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = updateSettingsSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let settings = await prisma.userSettings.findFirst()
    if (!settings) {
      settings = await prisma.userSettings.create({
        data: {
          watchlist: (parsed.data.watchlist ?? []) as any,
          blackboardConfig: (parsed.data.blackboardConfig ?? {}) as any,
          preferences: (parsed.data.preferences ?? {}) as any,
        },
      })
    } else {
      const updateData: any = {}
      if (parsed.data.watchlist !== undefined) updateData.watchlist = parsed.data.watchlist
      if (parsed.data.blackboardConfig !== undefined) updateData.blackboardConfig = parsed.data.blackboardConfig
      if (parsed.data.preferences !== undefined) updateData.preferences = parsed.data.preferences

      settings = await prisma.userSettings.update({
        where: { id: settings.id },
        data: updateData,
      })
    }

    return NextResponse.json(settings)
  } catch (error) {
    console.error("Failed to update settings:", error)
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    )
  }
}
