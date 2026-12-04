import "server-only"
import { readPortfolio, upsertDaily, type DailySnapshot } from "./google-sheets"
import { getOkxValuation, getP2PRate, okxConfigured } from "./okx"
import { computeSummary } from "./portfolio"

/** Today's date in Vietnam (yyyy-mm-dd) — snapshots are per local day. */
export const todayVN = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date())

/**
 * Record today's portfolio value in the Daily tab (one row per day; re-running the same day updates it).
 * Needs the OKX key for the balance; the rate falls back to the sheet's N14 if OKX P2P is down.
 */
export async function takeDailySnapshot(): Promise<DailySnapshot> {
  if (!okxConfigured()) throw new Error("OKX not configured")
  const [sheet, okx, p2p] = await Promise.all([
    readPortfolio(),
    getOkxValuation(),
    getP2PRate().catch(() => null),
  ])
  const inputs = { currentTotalUsdt: okx.totalUsdt, currentRate: p2p?.rate ?? sheet.inputs.currentRate }
  const s = computeSummary(sheet.transactions, inputs)
  const snapshot: DailySnapshot = {
    date: todayVN(),
    holdingUsdt: s.currentTotalUsdt,
    rate: s.currentRate,
    valueVnd: s.currentValueVnd,
    investedVnd: s.totalVnd,
    investedUsdt: s.totalUsdt,
    pnlUsdt: s.roiUsdt,
    roi: s.roiPct,
  }
  await upsertDaily(snapshot)
  return snapshot
}
