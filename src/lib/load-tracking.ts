import "server-only"
import { cache } from "react"
import { connection } from "next/server"
import { getOpenOrders, getOrderHistory, getSpotHistory, getSpotHoldings, spotConfigured } from "./okx-spot"

type Part<T> = { ok: true; value: T } | { ok: false; error: string }

const settle = <T,>(p: Promise<T>): Promise<Part<T>> =>
  p.then(
    (value) => ({ ok: true as const, value }),
    (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) })
  )

/** Spot holdings, orders and position history from OKX. Each part fails on its own. */
export const loadTracking = cache(async () => {
  await connection()
  if (!spotConfigured()) return { configured: false as const }
  const [holdings, openOrders, orderHistory, history] = await Promise.all([
    settle(getSpotHoldings()),
    settle(getOpenOrders()),
    settle(getOrderHistory()),
    settle(getSpotHistory()),
  ])
  return { configured: true as const, holdings, openOrders, orderHistory, history }
})
