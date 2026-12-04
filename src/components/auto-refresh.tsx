"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { RefreshCwIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })

/**
 * Re-fetches the page's server data (OKX holding, positions, P2P rate, sheet) every `intervalMs`
 * while the tab is visible, and right away when you come back to a stale tab.
 * Client state such as the time filter is kept. Shows when the data was last updated.
 */
export function AutoRefresh({ intervalMs = 30_000, className }: { intervalMs?: number; className?: string }) {
  const router = useRouter()
  const [refreshing, start] = useTransition()
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const last = useRef(0)

  useEffect(() => {
    last.current = Date.now()
    setUpdatedAt(last.current)

    const refresh = () => {
      if (document.visibilityState !== "visible") return
      last.current = Date.now()
      start(() => router.refresh())
    }
    const id = setInterval(refresh, intervalMs)
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= intervalMs) refresh()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [router, intervalMs])

  // stamp the time once the refreshed data has arrived
  const wasRefreshing = useRef(false)
  useEffect(() => {
    if (wasRefreshing.current && !refreshing) setUpdatedAt(Date.now())
    wasRefreshing.current = refreshing
  }, [refreshing])

  if (!updatedAt) return null
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums", className)}
      title={`Live data refreshes every ${intervalMs / 1000}s while this tab is open`}
    >
      <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
      {refreshing ? "Updating…" : `Updated ${time.format(updatedAt)}`}
    </span>
  )
}
