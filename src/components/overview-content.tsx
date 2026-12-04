"use client"

import { useMemo, useState } from "react"
import { AutoRefresh } from "@/components/auto-refresh"
import { KpiCards } from "@/components/kpi-cards"
import { PortfolioCharts } from "@/components/portfolio-charts"
import { PricePanels } from "@/components/price-panels"
import { TimeFilter } from "@/components/time-filter"
import type { ClosedDay, Position, Ticker } from "@/lib/okx"
import type { DailySnapshot } from "@/lib/google-sheets"
import {
  RANGE_PRESETS,
  fmtDate,
  inRange,
  type DateRange,
  type HoldingSource,
  type RangePreset,
  type Summary,
  type Transaction,
} from "@/lib/portfolio"

export function OverviewContent({
  transactions,
  summary,
  holding,
  tickers,
  positions,
  closedDays,
  history,
}: {
  transactions: Transaction[]
  summary: Summary
  holding: HoldingSource
  tickers: Ticker[] | null
  positions: Position[] | null
  closedDays: ClosedDay[] | null
  history: DailySnapshot[]
}) {
  const [preset, setPreset] = useState<RangePreset>("all")
  const [range, setRange] = useState<DateRange>({})

  const firstDate = useMemo(() => transactions.map((t) => t.date).sort()[0], [transactions])
  const filtered = useMemo(() => transactions.filter((t) => inRange(t.date, range)), [transactions, range])

  const period = useMemo(() => {
    const totalVnd = filtered.reduce((a, t) => a + t.valueVnd, 0)
    const totalUsdt = filtered.reduce((a, t) => a + t.valueUsdt, 0)
    return { totalVnd, totalUsdt, avgRate: totalUsdt ? totalVnd / totalUsdt : 0, count: filtered.length }
  }, [filtered])

  const isAll = !range.from && !range.to
  const label = RANGE_PRESETS.find((p) => p.value === preset)?.label ?? "All time"
  const start = range.from ?? firstDate
  const end = range.to

  return (
    // On lg+ (where everything is a grid) the page fills exactly one screen:
    // 100svh − content-card margin (2 × 0.75rem) − top bar (3.5rem) − page padding (2 × 1.5rem). Leftover height: 1/3 to the KPI row, 2/3 to the charts.
    // Total invested and the Rate table are on the Dashboard.
    <div className="flex flex-col gap-4 lg:min-h-[calc(100svh-8rem)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {start ? (
              <>
                {end ? "From" : "Since"} <span className="font-medium text-foreground">{fmtDate(start)}</span>
                {end && (
                  <>
                    {" "}
                    to <span className="font-medium text-foreground">{fmtDate(end)}</span>
                  </>
                )}
                {` · ${period.count} transaction${period.count === 1 ? "" : "s"}`}
              </>
            ) : (
              "No transactions yet"
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <AutoRefresh intervalMs={30_000} className="hidden sm:inline-flex" />
          <TimeFilter
            preset={preset}
            range={range}
            minDate={firstDate}
            onChange={(p, r) => {
              setPreset(p)
              setRange(r)
            }}
          />
        </div>
      </div>

      <KpiCards
        summary={summary}
        period={period}
        periodLabel={isAll ? null : label}
        holding={holding}
        history={history}
        positions={positions}
      />
      <PortfolioCharts
        transactions={transactions}
        summary={summary}
        range={range}
        history={history}
        closedDays={closedDays}
        side={<PricePanels initial={tickers} />}
      />
    </div>
  )
}
