import "server-only"
import { cache } from "react"
import { connection } from "next/server"
import { readDaily, readPortfolio, type DailySnapshot } from "./google-sheets"
import {
  getClosedDays,
  getOkxValuation,
  getP2PRate,
  getPositions,
  getTickers,
  okxConfigured,
  type ClosedDay,
  type Position,
  type Ticker,
} from "./okx"
import { computeSummary, type HoldingSource, type RateSource } from "./portfolio"

const settle = <T,>(p: Promise<T>) =>
  p.then(
    (value) => ({ ok: true as const, value }),
    (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) })
  )

/**
 * Fresh read of the sheet plus live OKX data, deduped within one request.
 * - Current holding: OKX account valuation (needs the read-only key); falls back to sheet N9.
 * - Current rate: OKX P2P USDT→VND (public); falls back to sheet N14.
 * - BTC / ETH tickers: OKX public market data (null if unreachable).
 * - History: the Daily tab (one snapshot per day).
 * - Positions: open OKX positions (null when OKX isn't set up or unreachable).
 * - Closed days: realized PNL / ROI of closed positions per day (null when OKX isn't set up or unreachable).
 */
export const loadPortfolio = cache(async () => {
  await connection()
  try {
    const [sheet, okx, p2p, tickers, daily, positions, closed] = await Promise.all([
      readPortfolio(),
      okxConfigured() ? settle(getOkxValuation()) : null,
      settle(getP2PRate()),
      settle(getTickers()),
      settle(readDaily()),
      okxConfigured() ? settle(getPositions()) : null,
      okxConfigured() ? settle(getClosedDays()) : null,
    ])
    const inputs = {
      currentTotalUsdt: okx?.ok ? okx.value.totalUsdt : sheet.inputs.currentTotalUsdt,
      currentRate: p2p.ok ? p2p.value.rate : sheet.inputs.currentRate,
    }
    const holding: HoldingSource = okx?.ok
      ? { source: "okx", at: okx.value.at, details: okx.value.details }
      : { source: "sheet", error: okx && !okx.ok ? okx.error : undefined }
    const rate: RateSource = p2p.ok ? { source: "okx-p2p", at: p2p.value.at } : { source: "sheet", error: p2p.error }
    return {
      ok: true as const,
      transactions: sheet.transactions,
      inputs,
      holding,
      rate,
      tickers: tickers.ok ? tickers.value : (null as Ticker[] | null),
      positions: positions?.ok ? positions.value : (null as Position[] | null),
      closedDays: closed?.ok ? closed.value : (null as ClosedDay[] | null),
      /** Daily tab snapshots, oldest first (empty until the first Sync / cron run) */
      history: daily.ok ? daily.value : ([] as DailySnapshot[]),
      summary: computeSummary(sheet.transactions, inputs),
    }
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : String(e) }
  }
})
