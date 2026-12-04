import { getOkxValuation, getP2PRate, okxConfigured } from "@/lib/okx"
import { updateCurrentRate, updateCurrentTotal } from "@/lib/google-sheets"
import { takeDailySnapshot } from "@/lib/snapshot"

/**
 * Daily job (see vercel.json, 01:00 UTC = 08:00 Vietnam):
 * - copies the OKX balance (N9) and the OKX P2P rate (N14) into the Deposit tab
 * - records today's value in the Daily tab (portfolio history)
 * Vercel sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 })
  }
  if (!okxConfigured()) return Response.json({ ok: false, error: "OKX not configured" }, { status: 400 })
  try {
    const v = await getOkxValuation()
    await updateCurrentTotal(v.totalUsdt)
    const rate = await getP2PRate().then((r) => r.rate, () => undefined)
    if (rate) await updateCurrentRate(rate)
    const snapshot = await takeDailySnapshot()
    return Response.json({ ok: true, snapshot })
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 })
  }
}
