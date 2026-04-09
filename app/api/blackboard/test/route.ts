import { NextRequest, NextResponse } from "next/server"

const BB_URL = process.env.BB_URL || "https://blackboard.adu.ac.ae"

export async function POST(request: NextRequest) {
  try {
    const { cookie } = await request.json()
    if (!cookie) {
      return NextResponse.json({ success: false, error: "No cookie provided" })
    }

    const res = await fetch(`${BB_URL}/learn/api/public/v1/users/me`, {
      headers: { Cookie: `BbRouter=${cookie}` },
    })

    if (!res.ok) {
      return NextResponse.json({ success: false, error: "Authentication failed" })
    }

    const data = await res.json()
    return NextResponse.json({
      success: true,
      name: `${data.name?.given || ""} ${data.name?.family || ""}`.trim(),
      studentId: data.studentId || "",
      email: data.contact?.email || "",
    })
  } catch {
    return NextResponse.json({ success: false, error: "Connection failed" })
  }
}
