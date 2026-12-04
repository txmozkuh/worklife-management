"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { AUTH_COOKIE, authToken, isAuthed } from "@/lib/auth"
import * as sheets from "@/lib/google-sheets"
import { getOkxValuation, getP2PFills, getP2PRate, getTickers, okxConfigured, type Ticker } from "@/lib/okx"
import { takeDailySnapshot } from "@/lib/snapshot"

export type ActionResult = { ok: true } | { ok: false; error: string }

async function guard() {
  const jar = await cookies()
  if (!(await isAuthed(jar.get(AUTH_COOKIE)?.value))) throw new Error("Unauthorized")
}

async function run(fn: () => Promise<void>): Promise<ActionResult> {
  try {
    await guard()
    await fn()
    revalidatePath("/")
    return { ok: true }
  } catch (e) {
    console.error(e)
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" }
  }
}

const txSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date"),
  type: z.string().min(1),
  rate: z.number().positive("Rate must be > 0"),
  valueVnd: z.number().positive("Value must be > 0"),
})


export async function createTransaction(input: z.infer<typeof txSchema>) {
  return run(() => sheets.createTransaction(txSchema.parse(input)))
}

// ---------- import completed OKX P2P buys ----------

export type P2PPeriod = "day" | "week" | "month"
const PERIOD_MS: Record<P2PPeriod, number> = { day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000 }

export type P2POrder = {
  id: string
  at: string
  /** date in Vietnam time, YYYY-MM-DD */
  date: string
  usdt: number
  /** the sheet already has a row for it (same day, same USDT within 1%) */
  inSheet: boolean
}

const vnDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso))

/** OKX P2P buys in the last day / week / month, each marked if the sheet already has it. */
export async function fetchP2POrders(
  period: P2PPeriod
): Promise<{ ok: true; orders: P2POrder[] } | { ok: false; error: string }> {
  try {
    await guard()
    if (!okxConfigured()) return { ok: false, error: "OKX API key isn't set up" }
    const [fills, { transactions }] = await Promise.all([
      getP2PFills(Date.now() - PERIOD_MS[period]),
      sheets.readPortfolio(),
    ])
    // match each fill to at most one sheet row (same VN day, USDT within 1% or 0,05)
    const used = new Set<number>()
    const orders = fills
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((f) => {
        const date = vnDate(f.at)
        const hit = transactions.find(
          (t) => !used.has(t.row) && t.date === date && Math.abs(t.valueUsdt - f.usdt) <= Math.max(0.05, f.usdt * 0.01)
        )
        if (hit) used.add(hit.row)
        return { id: f.id, at: f.at, date, usdt: f.usdt, inSheet: Boolean(hit) }
      })
    return { ok: true, orders }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

const importSchema = z
  .array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      usdt: z.number().positive(),
      valueVnd: z.number().positive("Enter the VND you paid"),
    })
  )
  .min(1, "Nothing to add")

/**
 * Add P2P buys to the sheet as new "P2P" rows (existing rows are never touched).
 * Rate = VND paid ÷ USDT received, so the sheet's USDT column equals what OKX credited.
 */
export async function importP2POrders(items: z.infer<typeof importSchema>) {
  return run(async () => {
    const list = importSchema.parse(items)
    await sheets.createTransactions(
      list.map((o) => ({
        date: o.date,
        type: "P2P",
        rate: Math.round((o.valueVnd / o.usdt) * 100) / 100,
        valueVnd: o.valueVnd,
      }))
    )
  })
}

export async function updateTransaction(row: number, input: z.infer<typeof txSchema>) {
  return run(() => sheets.updateTransaction(row, txSchema.parse(input)))
}

export async function deleteTransaction(row: number) {
  return run(() => sheets.deleteTransaction(row))
}

export async function updateCurrentRate(rate: number) {
  return run(() => sheets.updateCurrentRate(z.number().positive("Rate must be > 0").parse(rate)))
}

/** Market USDT→VND rate from CoinGecko (free, no key). */
export async function fetchMarketRate(): Promise<number | null> {
  await guard()
  try {
    const res = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=vnd", {
      cache: "no-store",
    })
    const json = (await res.json()) as { tether?: { vnd?: number } }
    return json.tether?.vnd ?? null
  } catch {
    return null
  }
}

/**
 * Re-read the sheet; also save live OKX values into it so the sheet's own formulas stay right:
 * OKX balance → N9 (needs the read-only key), OKX P2P rate → N14.
 */
export async function syncFromSheet(): Promise<ActionResult & { okxTotal?: number; p2pRate?: number }> {
  await guard()
  let okxTotal: number | undefined
  let p2pRate: number | undefined
  try {
    if (okxConfigured()) {
      okxTotal = (await getOkxValuation()).totalUsdt
      await sheets.updateCurrentTotal(okxTotal)
    }
    p2pRate = await getP2PRate().then(
      (r) => r.rate,
      () => undefined // P2P unreachable: keep the sheet's rate as is
    )
    if (p2pRate) await sheets.updateCurrentRate(p2pRate)
    // record/refresh today's row in the Daily tab (history chart)
    if (okxConfigured()) await takeDailySnapshot()
  } catch (e) {
    revalidatePath("/")
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  revalidatePath("/")
  return { ok: true, okxTotal, p2pRate }
}

/** Live BTC / ETH tickers for client polling (public OKX data, cached 10s server-side). */
export async function fetchTickers(): Promise<Ticker[] | null> {
  await guard()
  return getTickers().catch(() => null)
}

export async function login(_: unknown, formData: FormData) {
  const pw = process.env.APP_PASSWORD
  if (pw && formData.get("password") !== pw) return { error: "Wrong password" }
  const jar = await cookies()
  jar.set(AUTH_COOKIE, await authToken(pw ?? ""), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  })
  redirect("/")
}

export async function logout() {
  const jar = await cookies()
  jar.delete(AUTH_COOKIE)
  redirect("/login")
}
