import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react"
import { LiveStatus } from "@/components/live-status"
import { PositionsCard } from "@/components/positions-card"
import { Private } from "@/components/private-value"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { fmtDate, fmtPct, fmtUsdt, fmtVnd, type HoldingSource, type Summary } from "@/lib/portfolio"
import type { DailySnapshot } from "@/lib/google-sheets"
import type { Position } from "@/lib/okx"
import { cn } from "@/lib/utils"

type Period = { totalVnd: number; totalUsdt: number; avgRate: number; count: number }

/**
 * Current holding, ROI and open positions. Holding and ROI are always all-time — they compare today's
 * balance with everything bought; only the AVG-rate line follows the time filter.
 * (Total invested lives on the Dashboard.)
 */
export function KpiCards({
  summary: s,
  period,
  periodLabel,
  holding,
  history = [],
  positions = null,
}: {
  summary: Summary
  period: Period
  /** null when showing all time */
  periodLabel: string | null
  holding: HoldingSource
  /** Daily snapshots, oldest first — used for "change since last snapshot" */
  history?: DailySnapshot[]
  /** open OKX positions (null = OKX unavailable) */
  positions?: Position[] | null
}) {
  // latest snapshot from an earlier day (today's row is the live value itself)
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date())
  const prev = [...history].reverse().find((h) => h.date < today)
  const delta = prev ? s.currentTotalUsdt - prev.holdingUsdt : null
  const up = s.roiUsdt >= 0
  const items = [
    {
      label: periodLabel ? "Current holding · All time" : "Current holding",
      value: `${fmtUsdt(s.currentTotalUsdt)} USDT`,
      private: true,
      sub: `≈ ${fmtVnd(s.currentValueVnd)}`,
      // AVG buy rate follows the time filter; current rate is today's
      change:
        prev && delta !== null
          ? {
              text: `${delta >= 0 ? "+" : ""}${fmtUsdt(delta)} USDT (${delta >= 0 ? "+" : ""}${fmtPct(
                prev.holdingUsdt ? delta / prev.holdingUsdt : 0
              )}) since ${fmtDate(prev.date).slice(0, 5)}`,
              up: delta >= 0,
            }
          : undefined,
      extra: `AVG rate${periodLabel ? ` (${periodLabel.toLowerCase()})` : ""} ${
        period.count ? fmtVnd(period.avgRate) : "—"
      } · Current ${fmtVnd(s.currentRate)}`,
      // only when OKX is set up: live, or disconnected (then the value is the sheet's N9)
      status: holding.source === "okx" ? { live: true } : holding.error ? { live: false, error: holding.error } : undefined,
    },
    {
      label: periodLabel ? "ROI · All time" : "ROI",
      value: fmtPct(s.roiPct),
      private: false,
      sub: `${up ? "+" : ""} ${fmtUsdt(s.roiUsdt)} USDT ≈ ${fmtVnd(s.unrealizedPnlVnd)}`,
      trend: up,
    },
  ]
  return (
    // On lg+ this row gets 1/3 of the leftover screen height (charts get 2/3) (see OverviewContent)
    <div className="grid gap-4 sm:grid-cols-2 lg:min-h-24 lg:grow lg:grid-cols-3">
      {items.map((it) => (
        <Card key={it.label} size="sm" className="justify-between">
          <CardHeader>
            <CardDescription className="flex items-center justify-between gap-2">
              {it.label}
              {"status" in it && it.status && (
                <LiveStatus
                  source="OKX"
                  live={it.status.live}
                  title={"error" in it.status ? `${it.status.error} — showing the sheet value` : undefined}
                />
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-end gap-1 text-right">
            <CardTitle
              className={cn(
                "flex items-center gap-1 text-lg font-medium tabular-nums group-data-[size=sm]/card:text-lg",
                it.trend === true && "text-emerald-500",
                it.trend === false && "text-red-500"
              )}
            >
              {it.trend === true && <ArrowUpRightIcon className="size-4" />}
              {it.trend === false && <ArrowDownRightIcon className="size-4" />}
              {it.private ? <Private>{it.value}</Private> : it.value}
            </CardTitle>
            <p className="text-xs text-muted-foreground tabular-nums">
              <Private>{it.sub}</Private>
            </p>
            {"change" in it && it.change && (
              <p
                className={cn(
                  "text-xs font-medium tabular-nums",
                  it.change.up ? "text-emerald-500" : "text-red-500"
                )}
              >
                <Private>{it.change.text}</Private>
              </p>
            )}
            {"extra" in it && it.extra && <p className="text-xs text-muted-foreground tabular-nums">{it.extra}</p>}
          </CardContent>
        </Card>
      ))}
      <PositionsCard positions={positions} />
    </div>
  )
}
