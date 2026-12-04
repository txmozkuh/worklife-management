"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"
import { syncFromSheet } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { fmtUsdt, fmtVnd } from "@/lib/portfolio"

/**
 * Sync with the Google Sheet: reload transactions, save the live OKX balance (N9) and P2P rate (N14),
 * and record today's Daily snapshot. Shows a toast with what was saved.
 */
export function useSheetSync() {
  const router = useRouter()
  const [syncing, start] = useTransition()

  const sync = () =>
    start(async () => {
      const res = await syncFromSheet()
      router.refresh()
      if (!res.ok) {
        toast.error("Couldn't reach OKX", {
          description:
            "Transactions were reloaded from the sheet, but the OKX balance and rate weren't updated. Try again in a moment.",
        })
        return
      }
      const saved = [
        res.okxTotal !== undefined && { label: "OKX balance", value: `${fmtUsdt(res.okxTotal)} USDT` },
        res.p2pRate !== undefined && { label: "P2P rate", value: fmtVnd(res.p2pRate) },
      ].filter((x): x is { label: string; value: string } => Boolean(x))
      toast.success("Synced with Google Sheet", {
        description: saved.length ? (
          <div className="mt-1 grid gap-0.5">
            <span>Transactions reloaded. Saved to the sheet:</span>
            {saved.map((x) => (
              <span key={x.label} className="flex justify-between gap-4 tabular-nums">
                <span>{x.label}</span>
                <span className="font-medium text-foreground">{x.value}</span>
              </span>
            ))}
          </div>
        ) : (
          "Transactions reloaded from the sheet."
        ),
      })
    })

  return { sync, syncing }
}

export function SyncSheetButton() {
  const { sync, syncing } = useSheetSync()
  return (
    <Button variant="outline" onClick={sync} disabled={syncing}>
      <RefreshCwIcon className={syncing ? "animate-spin" : ""} />
      {syncing ? "Syncing…" : "Sync sheet"}
    </Button>
  )
}
