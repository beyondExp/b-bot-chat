import { NextResponse } from "next/server"
import { mainApiBase } from "@/lib/main-api"

/** The signed-in user's token cap on a company key. The key itself stays on the server. */
export async function GET(request: Request) {
  const mainApiUrl = mainApiBase()
  if (!mainApiUrl) {
    return NextResponse.json({ error: "MAIN_API_URL not configured" }, { status: 500 })
  }

  const auth = request.headers.get("Authorization") || ""
  if (!auth) {
    return NextResponse.json({ error: "auth_required" }, { status: 401 })
  }

  const keyId = new URL(request.url).searchParams.get("key_id") || ""
  if (!/^\d+$/.test(keyId)) {
    return NextResponse.json({ error: "key_required" }, { status: 400 })
  }

  try {
    const res = await fetch(`${mainApiUrl}/v1/company-provider-keys/${keyId}/allowance`, {
      headers: { Authorization: auth },
      cache: "no-store",
    })
    const data = await res.json().catch(() => ({}))
    return NextResponse.json(data, { status: res.status })
  } catch (error) {
    console.error("Company key allowance fetch failed:", error)
    return NextResponse.json({ error: "allowance_unavailable" }, { status: 502 })
  }
}
