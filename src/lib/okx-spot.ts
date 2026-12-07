import "server-only"
import { okxConfigured, okxGet } from "./okx"

// Read-only spot data for the Tracking page: current spot holdings, open orders, order history
// and the position history derived from fills. Only needs a "Read" API key.
//
// Local UI testing without an OKX key: point OKX_MOCK_FILE at a JSON file shaped like
// { "balance": [...details], "pending": [...], "orders": [...], "fills": [...] } (raw OKX rows).

const MOCK = process.env.OKX_MOCK_FILE

export const spotConfigured = () => Boolean(MOCK) || okxConfigured()

async function get<T>(path: string): Promise<T> {
  if (!MOCK) return okxGet<T>(path)
  const { readFile } = await import("node:fs/promises")
  const mock = JSON.parse(await readFile(MOCK, "utf8")) as Record<string, unknown[]>
  const key = path.includes("/account/balance")
    ? "balance"
    : path.includes("orders-pending")
      ? "pending"
      : path.includes("orders-history")
        ? "orders"
        : "fills"
  // paginated callers stop once a page has < 100 rows, so return everything on the first page only
  if (/[?&]after=/.test(path)) return [] as T
  return (key === "balance" ? [{ details: mock.balance ?? [] }] : (mock[key] ?? [])) as T
}

const n = (v?: string) => Number(v ?? 0) || 0
const nOrNull = (v?: string) => (v === undefined || v === "" ? null : Number(v))

/** Small TTL cache so the 30s auto-refresh doesn't hammer OKX's rate limits. */
function cached<T>(ttlMs: number, fn: () => Promise<T>) {
  let hit: { value: T; at: number } | null = null
  let inflight: Promise<T> | null = null
  return async (): Promise<T> => {
    if (hit && Date.now() - hit.at < ttlMs) return hit.value
    inflight ??= fn()
      .then((value) => {
        hit = { value, at: Date.now() }
        return value
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }
}

const STABLES = new Set(["USDT", "USDC", "USD", "DAI", "FDUSD", "TUSD", "PYUSD"])
/** Holdings worth less than this (USD) are dust and hidden from the positions table. */
export const DUST_USD = 1

// ---------- live spot prices (public) ----------

export type SpotPrice = { last: number; open24h: number }

/** Every *-USDT spot ticker in one call, keyed by base coin. */
export const getSpotPrices = cached(10_000, async (): Promise<Record<string, SpotPrice>> => {
  const base = process.env.OKX_BASE_URL || "https://www.okx.com"
  const res = await fetch(`${base}/api/v5/market/tickers?instType=SPOT`, { cache: "no-store" })
  const j = (await res.json()) as { code: string; msg: string; data: { instId: string; last: string; open24h: string }[] }
  if (j.code !== "0") throw new Error(`OKX tickers: ${j.code} ${j.msg}`)
  const out: Record<string, SpotPrice> = {}
  for (const t of j.data) {
    const [b, q] = t.instId.split("-")
    if (q === "USDT") out[b] = { last: n(t.last), open24h: n(t.open24h) }
  }
  return out
})

// ---------- current spot positions ----------

export type SpotHolding = {
  ccy: string
  /** total amount (available + in open orders) */
  amount: number
  available: number
  /** locked in open orders */
  frozen: number
  /** OKX's average cost of the current holding, USDT; null when OKX doesn't know it */
  avgCost: number | null
  price: number
  /** 24h price change as a fraction */
  change24h: number
  valueUsd: number
  /** unrealized PNL on the holding, USDT (OKX's spotUpl, or amount × (price − avgCost)) */
  upl: number | null
  uplRatio: number | null
  /** realized + unrealized since you started holding, USDT (OKX's totalPnl) */
  totalPnl: number | null
}

/** Coins in the trading account, biggest first. Stablecoins are cash, not positions, so they're left out. */
export const getSpotHoldings = cached(10_000, async () => {
  const [[acct], prices] = await Promise.all([
    get<{ details: Record<string, string>[] }[]>("/api/v5/account/balance"),
    getSpotPrices().catch(() => ({}) as Record<string, SpotPrice>),
  ])
  const all = (acct?.details ?? [])
    .filter((d) => !STABLES.has(d.ccy))
    .map((d): SpotHolding => {
      const amount = n(d.eq) || n(d.cashBal)
      const p = prices[d.ccy]
      const price = p?.last || (amount ? n(d.eqUsd) / amount : 0)
      const avgCost = nOrNull(d.openAvgPx) || nOrNull(d.accAvgPx) || null
      const upl = nOrNull(d.spotUpl) ?? (avgCost ? amount * (price - avgCost) : null)
      const uplRatio = nOrNull(d.spotUplRatio) ?? (avgCost ? price / avgCost - 1 : null)
      return {
        ccy: d.ccy,
        amount,
        available: n(d.availBal),
        frozen: n(d.frozenBal),
        avgCost,
        price,
        change24h: p?.open24h ? p.last / p.open24h - 1 : 0,
        valueUsd: price ? amount * price : n(d.eqUsd),
        upl,
        uplRatio,
        totalPnl: nOrNull(d.totalPnl),
      }
    })
    .sort((a, b) => b.valueUsd - a.valueUsd)
  const holdings = all.filter((h) => h.valueUsd >= DUST_USD)
  const cash = (acct?.details ?? [])
    .filter((d) => STABLES.has(d.ccy))
    .reduce((a, d) => a + (n(d.eqUsd) || n(d.eq)), 0)
  return { holdings, dust: all.length - holdings.length, cashUsd: cash }
})

// ---------- orders ----------

export type SpotOrder = {
  ordId: string
  instId: string
  side: "buy" | "sell"
  ordType: string
  /** limit price; null for market orders */
  px: number | null
  /** order size, in `szCcy` */
  sz: number
  szCcy: string
  /** filled amount, base coin */
  filled: number
  avgPx: number | null
  /** filled value in the quote coin */
  total: number
  fee: number
  feeCcy: string
  state: string
  createdAt: string
  updatedAt: string
}

function toOrder(o: Record<string, string>): SpotOrder {
  const [base, quote] = o.instId.split("-")
  const filled = n(o.accFillSz)
  const avgPx = nOrNull(o.avgPx) || null
  // spot market buys are sized in the quote coin unless tgtCcy says otherwise
  const quoteSized = o.tgtCcy === "quote_ccy" || (!o.tgtCcy && o.ordType === "market" && o.side === "buy")
  return {
    ordId: o.ordId,
    instId: o.instId,
    side: o.side === "sell" ? "sell" : "buy",
    ordType: o.ordType,
    px: o.ordType === "market" ? null : nOrNull(o.px) || null,
    sz: n(o.sz),
    szCcy: quoteSized ? quote : base,
    filled,
    avgPx,
    total: filled * (avgPx ?? 0),
    fee: n(o.fee),
    feeCcy: o.feeCcy,
    state: o.state,
    createdAt: new Date(n(o.cTime)).toISOString(),
    updatedAt: new Date(n(o.uTime) || n(o.cTime)).toISOString(),
  }
}

/** Live / partially filled spot orders. */
export const getOpenOrders = cached(10_000, async () =>
  (await get<Record<string, string>[]>("/api/v5/trade/orders-pending?instType=SPOT&limit=100")).map(toOrder)
)

/** Finished spot orders (filled or canceled) from the last 3 months, newest first. */
export const getOrderHistory = cached(30_000, async () => {
  const rows: Record<string, string>[] = []
  let after = ""
  for (let page = 0; page < 10; page++) {
    const data = await get<Record<string, string>[]>(
      `/api/v5/trade/orders-history-archive?instType=SPOT&limit=100${after ? `&after=${after}` : ""}`
    )
    rows.push(...data)
    if (data.length < 100) break
    after = data.at(-1)!.ordId
  }
  return rows.map(toOrder).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

// ---------- position history (derived from fills) ----------

export type ClosedSpotPosition = {
  id: string
  instId: string
  ccy: string
  openedAt: string
  closedAt: string
  bought: number
  /** average buy price; null when the coins were bought before OKX's 3-month fill window */
  avgBuy: number | null
  sold: number
  avgSell: number
  /** realized PNL after fees, quote coin; null when the buy cost is unknown */
  pnl: number | null
  /** pnl ÷ cost of what was sold */
  pnlRatio: number | null
  trades: number
}

type Fill = { instId: string; side: string; fillPx: string; fillSz: string; fee: string; feeCcy: string; ts: string; billId: string }

/**
 * OKX has no "spot position history", so it's rebuilt from fills (last 3 months): a position opens
 * with a buy and closes once what's left is dust. Realized PNL uses the average-cost method, fees included.
 * Sells of coins bought before the window have no known cost, so their PNL is left empty.
 */
export const getSpotHistory = cached(60_000, async (): Promise<ClosedSpotPosition[]> => {
  const fills: Fill[] = []
  let after = ""
  for (let page = 0; page < 20; page++) {
    const data = await get<Fill[]>(`/api/v5/trade/fills-history?instType=SPOT&limit=100${after ? `&after=${after}` : ""}`)
    fills.push(...data)
    if (data.length < 100) break
    after = data.at(-1)!.billId
  }

  const byInst = new Map<string, Fill[]>()
  for (const f of fills) {
    const [, quote] = f.instId.split("-")
    if (!STABLES.has(quote)) continue // only coin/stablecoin pairs have a USD PNL
    byInst.set(f.instId, [...(byInst.get(f.instId) ?? []), f])
  }

  type Open = {
    instId: string
    openedAt: number
    lastAt: number
    known: boolean
    qty: number
    cost: number
    bought: number
    buyValue: number
    sold: number
    sellValue: number
    costSold: number
    pnl: number
    trades: number
  }
  const out: ClosedSpotPosition[] = []
  const close = (p: Open) => {
    const [ccy] = p.instId.split("-")
    out.push({
      id: `${p.instId}-${p.openedAt}`,
      instId: p.instId,
      ccy,
      openedAt: new Date(p.openedAt).toISOString(),
      closedAt: new Date(p.lastAt).toISOString(),
      bought: p.bought,
      avgBuy: p.known && p.bought ? p.buyValue / p.bought : null,
      sold: p.sold,
      avgSell: p.sold ? p.sellValue / p.sold : 0,
      pnl: p.known ? p.pnl : null,
      pnlRatio: p.known && p.costSold ? p.pnl / p.costSold : null,
      trades: p.trades,
    })
  }

  for (const [instId, list] of byInst) {
    const [base] = instId.split("-")
    let pos: Open | null = null
    for (const f of list.sort((a, b) => n(a.ts) - n(b.ts))) {
      const px = n(f.fillPx)
      const sz = n(f.fillSz)
      const ts = n(f.ts)
      const fee = n(f.fee) // negative = paid
      const feeInBase = f.feeCcy === base
      if (f.side === "buy") {
        // a buy after selling pre-window coins starts a fresh, fully known position
        if (pos && !pos.known) {
          close(pos)
          pos = null
        }
        pos ??= { instId, openedAt: ts, lastAt: ts, known: true, qty: 0, cost: 0, bought: 0, buyValue: 0, sold: 0, sellValue: 0, costSold: 0, pnl: 0, trades: 0 }
        pos.bought += sz
        pos.buyValue += px * sz
        pos.qty += sz + (feeInBase ? fee : 0)
        pos.cost += px * sz - (feeInBase ? 0 : fee)
      } else {
        pos ??= { instId, openedAt: ts, lastAt: ts, known: false, qty: 0, cost: 0, bought: 0, buyValue: 0, sold: 0, sellValue: 0, costSold: 0, pnl: 0, trades: 0 }
        const avg = pos.qty > 0 ? pos.cost / pos.qty : 0
        const matched = Math.min(sz, Math.max(pos.qty, 0))
        pos.sold += sz
        pos.sellValue += px * sz
        pos.costSold += avg * matched
        pos.pnl += (px - avg) * matched + (feeInBase ? fee * px : fee)
        pos.cost -= avg * matched
        pos.qty -= sz
      }
      pos.trades++
      pos.lastAt = ts
      if (pos.known && f.side === "sell" && pos.qty * px < DUST_USD) {
        close(pos)
        pos = null
      }
    }
    // a known position still open is a current holding, not history; unknown-cost sells are history
    if (pos && !pos.known) close(pos)
  }
  return out.sort((a, b) => b.closedAt.localeCompare(a.closedAt))
})
