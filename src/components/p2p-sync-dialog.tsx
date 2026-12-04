"use client"

import { useState, useTransition } from "react"
import { CheckIcon, Loader2Icon, RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"
import { fetchP2POrders, importP2POrders, type P2POrder, type P2PPeriod } from "@/app/actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useSheetSync } from "@/components/sheet-sync"
import { fmtUsdt, fmtVnd } from "@/lib/portfolio"
import { cn } from "@/lib/utils"

const PERIODS: { value: P2PPeriod; label: string; hint: string }[] = [
  { value: "day", label: "Day", hint: "last 24 hours" },
  { value: "week", label: "Week", hint: "last 7 days" },
  { value: "month", label: "Month", hint: "last 30 days" },
]

const when = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))

/** "1.000.000" / "1000000" / "1,000,000" → 1000000 */
const parseVnd = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0

/**
 * Pull completed OKX P2P buys for a period and add the ones missing from the sheet.
 * Existing rows are never changed. OKX doesn't report the VND paid, so it's typed in here.
 */
export function P2PSyncDialog() {
  // after adding rows, run the same Sync sheet (OKX balance, P2P rate, Daily snapshot)
  const { sync, syncing } = useSheetSync()
  const [open, setOpen] = useState(false)
  const [period, setPeriod] = useState<P2PPeriod>("week")
  const [orders, setOrders] = useState<P2POrder[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vnd, setVnd] = useState<Record<string, string>>({})
  const [loading, startLoad] = useTransition()
  const [saving, startSave] = useTransition()

  const load = (p: P2PPeriod) => {
    setPeriod(p)
    startLoad(async () => {
      const res = await fetchP2POrders(p)
      if (res.ok) {
        setOrders(res.orders)
        setError(null)
      } else {
        setOrders(null)
        setError(res.error)
      }
    })
  }

  const missing = orders?.filter((o) => !o.inSheet) ?? []
  const ready = missing.filter((o) => parseVnd(vnd[o.id] ?? "") > 0)

  const save = () =>
    startSave(async () => {
      const res = await importP2POrders(
        ready.map((o) => ({ date: o.date, usdt: o.usdt, valueVnd: parseVnd(vnd[o.id]) }))
      )
      if (!res.ok) return void toast.error("Couldn't add to the sheet", { description: res.error })
      toast.success(`Added ${ready.length} P2P order${ready.length === 1 ? "" : "s"} to your Google Sheet`)
      setVnd({})
      setOpen(false)
      sync()
    })

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) load(period)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" disabled={syncing}>
          <RefreshCwIcon className={syncing ? "animate-spin" : ""} /> Sync P2P
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sync P2P orders</DialogTitle>
          <DialogDescription>
            Completed OKX P2P buys. Orders already in the sheet are left as they are — for new ones, enter the VND
            you paid and they&apos;ll be added as new rows.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-muted p-0.5" role="tablist" aria-label="Period">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                role="tab"
                aria-selected={period === p.value}
                onClick={() => load(p.value)}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium text-muted-foreground transition-colors",
                  period === p.value && "bg-background text-foreground shadow-sm"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {PERIODS.find((p) => p.value === period)?.hint}
            {orders && ` · ${orders.length} order${orders.length === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="max-h-80 min-h-24 overflow-y-auto rounded-lg border">
          {loading ? (
            <p className="flex h-24 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" /> Loading orders from OKX…
            </p>
          ) : error ? (
            <p className="flex h-24 items-center justify-center px-4 text-center text-sm text-red-500">{error}</p>
          ) : !orders?.length ? (
            <p className="flex h-24 items-center justify-center text-sm text-muted-foreground">
              No P2P orders in this period.
            </p>
          ) : (
            orders
              .slice()
              .reverse()
              .map((o) => {
                const v = parseVnd(vnd[o.id] ?? "")
                return (
                  <div key={o.id} className="flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium tabular-nums">{fmtUsdt(o.usdt)} USDT</div>
                      <div className="text-xs text-muted-foreground tabular-nums">{when(o.at)}</div>
                    </div>
                    {o.inSheet ? (
                      <Badge variant="secondary" className="gap-1">
                        <CheckIcon /> In sheet
                      </Badge>
                    ) : (
                      <div className="flex w-44 flex-col items-end gap-0.5">
                        <Input
                          inputMode="numeric"
                          placeholder="VND paid"
                          aria-label={`VND paid for ${fmtUsdt(o.usdt)} USDT`}
                          className="h-8 text-right tabular-nums"
                          value={vnd[o.id] ?? ""}
                          onChange={(e) => {
                            const n = parseVnd(e.target.value)
                            setVnd((s) => ({ ...s, [o.id]: n ? n.toLocaleString("vi-VN") : "" }))
                          }}
                        />
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {v ? `Rate ${fmtVnd(v / o.usdt)}` : "New — not in sheet"}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })
          )}
        </div>

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {orders && !loading && (missing.length ? `${missing.length} not in sheet yet` : "Everything is in the sheet")}
          </span>
          <Button onClick={save} disabled={!ready.length || saving || loading}>
            {saving ? (
              <>
                <Loader2Icon className="animate-spin" /> Adding…
              </>
            ) : (
              `Add ${ready.length || ""} to sheet`.replace("  ", " ")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
