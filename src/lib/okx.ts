import "server-only"
import { createHmac } from "node:crypto"

// Read-only OKX v5 client. Needs an API key with "Read" permission only.
// Docs: https://www.okx.com/docs-v5/en/#overview-rest-authentication

const BASE = process.env.OKX_BASE_URL || "https://www.okx.com"

export function okxConfigured() {
  return Boolean(process.env.OKX_API_KEY && process.env.OKX_API_SECRET && process.env.OKX_API_PASSPHRASE)
}

export async function okxGet<T>(path: string): Promise<T> {
  const key = process.env.OKX_API_KEY!
  const secret = process.env.OKX_API_SECRET!
  const passphrase = process.env.OKX_API_PASSPHRASE!
  const timestamp = new Date().toISOString() // ISO 8601 with ms, UTC
  // prehash = timestamp + METHOD + requestPath (incl. query) + body (empty for GET)
  const sign = createHmac("sha256", secret).update(`${timestamp}GET${path}`).digest("base64")

  const res = await fetch(BASE + path, {
    headers: {
      "OK-ACCESS-KEY": key,
      "OK-ACCESS-SIGN": sign,
      "OK-ACCESS-TIMESTAMP": timestamp,
      "OK-ACCESS-PASSPHRASE": passphrase,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  })
  const json = (await res.json().catch(() => null)) as { code?: string; msg?: string; data?: T } | null
  if (!json || json.code !== "0") {
    throw new Error(`OKX ${path.split("?")[0]} failed: ${json?.code ?? res.status} ${json?.msg || res.statusText}`)
  }
  return json.data as T
}

export type OkxValuation = {
  /** total of all OKX accounts, valued in USDT */
  totalUsdt: number
  /** per account type, in USDT */
  details: { trading: number; funding: number; earn: number; classic: number }
  /** ISO time OKX computed the valuation */
  at: string
}

// OKX rate-limits asset-valuation (~1 call / second). "Sync" calls it and the page reload right
// after calls it again, so: share one result for a few seconds, retry once on 429, and if OKX
// still refuses, reuse a recent value rather than falling back to the sheet.
const FRESH_MS = 15_000
const STALE_OK_MS = 10 * 60_000
let last: { value: OkxValuation; fetchedAt: number } | null = null
let inflight: Promise<OkxValuation> | null = null

const isRateLimit = (e: unknown) => e instanceof Error && /\b50011\b|429/.test(e.message)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Total value of every OKX account (trading, funding, earn…) in USDT. */
export async function getOkxValuation(): Promise<OkxValuation> {
  if (last && Date.now() - last.fetchedAt < FRESH_MS) return last.value
  inflight ??= (async () => {
    try {
      let value: OkxValuation
      try {
        value = await fetchValuation()
      } catch (e) {
        if (!isRateLimit(e)) throw e
        await sleep(1100)
        value = await fetchValuation()
      }
      last = { value, fetchedAt: Date.now() }
      return value
    } catch (e) {
      if (last && Date.now() - last.fetchedAt < STALE_OK_MS) return last.value
      throw e
    } finally {
      inflight = null
    }
  })()
  return inflight
}

async function fetchValuation(): Promise<OkxValuation> {
  const [d] = await okxGet<
    { totalBal: string; ts: string; details?: Partial<Record<keyof OkxValuation["details"], string>> }[]
  >("/api/v5/asset/asset-valuation?ccy=USDT")
  const n = (v?: string) => Number(v ?? 0) || 0
  return {
    totalUsdt: n(d?.totalBal),
    details: {
      trading: n(d?.details?.trading),
      funding: n(d?.details?.funding),
      earn: n(d?.details?.earn),
      classic: n(d?.details?.classic),
    },
    at: new Date(Number(d?.ts) || Date.now()).toISOString(),
  }
}

// ---------- public market data (no API key needed) ----------

/** Small TTL cache so page loads, Sync and polling share calls. */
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

export type P2PRate = { rate: number; at: string }

/**
 * USDT → VND rate from OKX P2P: what merchants pay to *buy* USDT from you (= what your USDT is worth).
 * Median of the 5 best offers, so one odd ad can't skew it.
 * Note: this endpoint is public but not part of OKX's documented API — it may change.
 */
export const getP2PRate = cached(60_000, async (): Promise<P2PRate> => {
  const qs = new URLSearchParams({
    quoteCurrency: "vnd",
    baseCurrency: "usdt",
    side: "buy",
    paymentMethod: "all",
    userType: "all",
    showTrade: "false",
    showFollow: "false",
    showAlreadyTraded: "false",
    isAbleFilter: "false",
    receivingAds: "false",
  })
  const res = await fetch(`${BASE}/v3/c2c/tradingOrders/books?${qs}`, {
    headers: { "User-Agent": "Mozilla/5.0" },
    cache: "no-store",
  })
  const json = (await res.json().catch(() => null)) as { code?: number | string; data?: { buy?: { price: string }[] } } | null
  const prices = (json?.data?.buy ?? [])
    .slice(0, 5)
    .map((a) => Number(a.price))
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
  if (!prices.length) throw new Error(`OKX P2P: no offers (code ${json?.code ?? res.status})`)
  return { rate: prices[Math.floor(prices.length / 2)], at: new Date().toISOString() }
})

export type Ticker = {
  instId: string
  last: number
  open24h: number
  high24h: number
  low24h: number
  /** 24h change as a fraction, e.g. 0.025 = +2.5% */
  change24h: number
  /** hourly closes, oldest → newest, last 24h */
  spark: number[]
  at: string
}

async function fetchTicker(instId: string): Promise<Ticker> {
  const get = async <T>(path: string) => {
    const res = await fetch(BASE + path, { cache: "no-store" })
    const j = (await res.json()) as { code: string; msg: string; data: T }
    if (j.code !== "0") throw new Error(`OKX ${path.split("?")[0]}: ${j.code} ${j.msg}`)
    return j.data
  }
  const [[t], candles] = await Promise.all([
    get<{ last: string; open24h: string; high24h: string; low24h: string; ts: string }[]>(
      `/api/v5/market/ticker?instId=${instId}`
    ),
    get<string[][]>(`/api/v5/market/candles?instId=${instId}&bar=1H&limit=24`),
  ])
  const last = Number(t.last)
  const open = Number(t.open24h)
  return {
    instId,
    last,
    open24h: open,
    high24h: Number(t.high24h),
    low24h: Number(t.low24h),
    change24h: open ? (last - open) / open : 0,
    // candles come newest-first: [ts, open, high, low, close, ...]
    spark: candles.map((c) => Number(c[4])).reverse(),
    at: new Date(Number(t.ts)).toISOString(),
  }
}

export const WATCHLIST = ["BTC-USDT", "ETH-USDT"] as const

/** Live BTC / ETH tickers (public, cached 10s). */
export const getTickers = cached(10_000, () => Promise.all(WATCHLIST.map(fetchTicker)))

// ---------- open positions (needs the read-only key) ----------

export type Position = {
  instId: string
  /** "long" | "short" (net mode is inferred from the sign of pos) */
  side: "long" | "short"
  /** contracts */
  size: number
  lever: number
  mgnMode: string
  avgPx: number
  markPx: number
  liqPx: number | null
  /** position value in USD */
  notionalUsd: number
  /** unrealized PNL, in the margin currency (USDT for linear swaps) */
  upl: number
  /** unrealized PNL / initial margin, e.g. 1.5 = +150% */
  uplRatio: number
  ccy: string
  openedAt: string
}

/** Open positions (swaps, futures, margin…), cached 10s. */
export const getPositions = cached(10_000, async (): Promise<Position[]> => {
  const rows = await okxGet<Record<string, string>[]>("/api/v5/account/positions")
  const n = (v?: string) => Number(v ?? 0) || 0
  return rows
    .filter((p) => n(p.pos) !== 0)
    .map((p): Position => ({
      instId: p.instId,
      side: p.posSide === "long" || p.posSide === "short" ? p.posSide : n(p.pos) < 0 ? "short" : "long",
      size: Math.abs(n(p.pos)),
      lever: n(p.lever),
      mgnMode: p.mgnMode,
      avgPx: n(p.avgPx),
      markPx: n(p.markPx),
      liqPx: p.liqPx ? n(p.liqPx) : null,
      notionalUsd: n(p.notionalUsd),
      upl: n(p.upl),
      uplRatio: n(p.uplRatio),
      ccy: p.ccy,
      openedAt: new Date(n(p.cTime) || Date.now()).toISOString(),
    }))
    .sort((a, b) => b.notionalUsd - a.notionalUsd)
})

// ---------- completed P2P buys ----------

export type P2PFill = {
  /** OKX bill id (stable, unique) */
  id: string
  /** ISO time the order completed */
  at: string
  /** USDT received */
  usdt: number
}

/**
 * Completed P2P buys since `sinceMs`. OKX doesn't expose P2P orders to API keys, but every completed
 * buy credits the funding account with a bill of type 117 ("Fulfill an order"). The VND paid isn't in it.
 */
export async function getP2PFills(sinceMs: number): Promise<P2PFill[]> {
  const out: P2PFill[] = []
  let after = ""
  for (let page = 0; page < 10; page++) {
    const rows = await okxGet<{ billId: string; ts: string; balChg: string }[]>(
      `/api/v5/asset/bills-history?ccy=USDT&type=117&limit=100&begin=${sinceMs}${after ? `&after=${after}` : ""}`
    )
    out.push(...rows.map((b) => ({ id: b.billId, at: new Date(Number(b.ts)).toISOString(), usdt: Number(b.balChg) })))
    if (rows.length < 100) break
    after = rows.at(-1)!.billId
  }
  return out.filter((f) => f.usdt > 0 && Date.parse(f.at) >= sinceMs)
}

// ---------- closed positions ----------

/** Realized result of the positions closed on one day (Vietnam time). USDT-margined only. */
export type ClosedDay = {
  /** yyyy-mm-dd, Asia/Ho_Chi_Minh */
  date: string
  /** realized PNL after fees and funding, USDT */
  pnl: number
  /** margin behind those positions, USDT — ROI = pnl / margin (same as OKX's PNL ratio) */
  margin: number
  trades: number
  wins: number
}

const vnDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })

/**
 * Closed positions grouped by the day they closed. OKX returns `pnlRatio` = realizedPnl ÷ margin,
 * so each position's margin is realizedPnl ÷ pnlRatio, and a day's ROI is Σ pnl ÷ Σ margin.
 * Coin-margined contracts (PNL in BTC/ETH) are left out.
 */
export const getClosedDays = cached(60_000, async (): Promise<ClosedDay[]> => {
  type Row = { ccy: string; realizedPnl: string; pnlRatio: string; uTime: string }
  const rows: Row[] = []
  let after = ""
  for (let page = 0; page < 20; page++) {
    const data = await okxGet<Row[]>(`/api/v5/account/positions-history?limit=100${after ? `&after=${after}` : ""}`)
    rows.push(...data)
    if (data.length < 100) break
    after = data.at(-1)!.uTime
  }
  const days = new Map<string, ClosedDay>()
  for (const r of rows) {
    if (r.ccy !== "USDT") continue
    const pnl = Number(r.realizedPnl) || 0
    const ratio = Number(r.pnlRatio) || 0
    const date = vnDate.format(new Date(Number(r.uTime)))
    const d = days.get(date) ?? { date, pnl: 0, margin: 0, trades: 0, wins: 0 }
    d.pnl += pnl
    if (ratio) d.margin += Math.abs(pnl / ratio)
    d.trades++
    if (pnl > 0) d.wins++
    days.set(date, d)
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
})
