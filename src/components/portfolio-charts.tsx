"use client"

import { useMemo } from "react"
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts"
import { DailyRoiCard } from "@/components/daily-roi-card"
import { Private } from "@/components/private-value"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import {
  fmtCompact,
  fmtDate,
  fmtUsdt,
  fmtVnd,
  inRange,
  type DateRange,
  type Summary,
  type Transaction,
} from "@/lib/portfolio"
import type { DailySnapshot } from "@/lib/google-sheets"
import type { ClosedDay } from "@/lib/okx"

const growthConfig = {
  usdt: { label: "USDT bought", color: "var(--chart-1)" },
  holding: { label: "OKX holding", color: "var(--chart-2)" },
} satisfies ChartConfig

const rateConfig = {
  rate: { label: "Buy rate", color: "var(--chart-2)" },
  avg: { label: "AVG rate", color: "var(--chart-4)" },
} satisfies ChartConfig

const monthlyConfig = {
  vnd: { label: "Deposited (VND)", color: "var(--chart-3)" },
} satisfies ChartConfig

export function PortfolioCharts({
  transactions,
  summary,
  range = {},
  side,
  history = [],
  closedDays = null,
}: {
  transactions: Transaction[]
  summary: Summary
  range?: DateRange
  /** Last cell of the second row (lg+: 4 of 12 columns), e.g. the BTC / ETH prices */
  side?: React.ReactNode
  /** Daily tab snapshots — drawn as the real holding line */
  history?: DailySnapshot[]
  /** Closed OKX positions per day, for the Daily ROI card (null = OKX not connected) */
  closedDays?: ClosedDay[] | null
}) {
  // Running totals are computed over all history, then cut to the range,
  // so "cumulative USDT" and "AVG rate" stay true even when zoomed in.
  const series = useMemo(
    () => cumulative(transactions).filter((p) => inRange(p.date, range)),
    [transactions, range]
  )

  // Capital growth: USDT bought (step, carried forward) + real OKX holding on snapshot days
  const growth = useMemo(
    () => growthSeries(transactions, history).filter((p) => inRange(p.date, range)),
    [transactions, history, range]
  )
  const hasHistory = growth.some((p) => p.holding !== undefined)

  const monthly = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of transactions) {
      if (!inRange(t.date, range)) continue
      map.set(t.date.slice(0, 7), (map.get(t.date.slice(0, 7)) ?? 0) + t.valueVnd)
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, vnd]) => ({ month, vnd }))
  }, [transactions, range])

  const shortDate = (v: string) => fmtDate(v).slice(0, 5)
  const dateLabel = (_: unknown, p: readonly { payload?: { date?: string } }[]) => fmtDate(p?.[0]?.payload?.date ?? "")

  return (
    // lg+: 12-col grid, 2 rows
    //   row 1: Capital growth (8) | Daily ROI (4), a bit taller (5fr vs 4fr)
    //   row 2: Exchange rate (4) | Monthly (4) | side (4)
    // md: Capital growth and Daily ROI full width, then 2 columns. Below md everything stacks.
    <div className="grid gap-4 md:grid-cols-2 lg:grow-2 lg:grid-cols-12 lg:grid-rows-[5fr_4fr]">
      <Card className="md:col-span-2 lg:col-span-8 lg:min-h-0">
        <CardHeader>
          <CardTitle>Capital growth</CardTitle>
          <CardDescription>
            {hasHistory ? "USDT bought vs your OKX holding (daily) — the gap is your profit" : "Cumulative USDT bought vs current holding"}
          </CardDescription>
        </CardHeader>
        <CardContent className="lg:min-h-0 lg:flex-1">
          <ChartContainer config={growthConfig} className="private-axis aspect-auto h-56 w-full lg:h-full lg:min-h-32">
            <ComposedChart data={growth} margin={{ left: 4, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="fillUsdt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-usdt)" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="var(--color-usdt)" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickFormatter={shortDate} minTickGap={24} />
              <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={fmtCompact} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={dateLabel}
                    formatter={(v, name) => (
                      <span className="flex w-full justify-between gap-3">
                        <span className="text-muted-foreground">
                          {growthConfig[name as keyof typeof growthConfig]?.label}
                        </span>
                        <span className="font-mono tabular-nums">
                          <Private>{fmtUsdt(Number(v))} USDT</Private>
                        </span>
                      </span>
                    )}
                  />
                }
              />
              {summary.currentTotalUsdt > 0 && (
                <ReferenceLine
                  ifOverflow="extendDomain"
                  y={summary.currentTotalUsdt}
                  stroke="var(--chart-5)"
                  strokeDasharray="4 4"
                  label={{ value: "Current", position: "insideTopLeft", fill: "var(--muted-foreground)", fontSize: 11 }}
                />
              )}
              <Area dataKey="usdt" type="monotone" stroke="var(--color-usdt)" fill="url(#fillUsdt)" strokeWidth={2} isAnimationActive={false} />
              {hasHistory && (
                <Line
                  dataKey="holding"
                  type="monotone"
                  stroke="var(--color-holding)"
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                  connectNulls
                  // no draw-in animation: the page auto-refreshes every 30s and a re-run animation
                  // can leave the line dashed/broken mid-way
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* key: a new time filter starts again on its latest month */}
      <DailyRoiCard key={`${range.from}-${range.to}`} days={closedDays} range={range} />

      <Card className="lg:col-span-4 lg:min-h-0">
        <CardHeader>
          <CardTitle>Exchange rate</CardTitle>
          <CardDescription>Each buy vs running AVG rate</CardDescription>
        </CardHeader>
        <CardContent className="lg:min-h-0 lg:flex-1">
          <ChartContainer config={rateConfig} className="aspect-auto h-56 w-full lg:h-full lg:min-h-32">
            <LineChart data={series} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickFormatter={shortDate} minTickGap={24} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                domain={["dataMin - 300", "dataMax + 300"]}
                tickFormatter={fmtCompact}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={dateLabel}
                    formatter={(v, name) => (
                      <span className="flex w-full justify-between gap-3">
                        <span className="text-muted-foreground">{rateConfig[name as keyof typeof rateConfig]?.label}</span>
                        <span className="font-mono tabular-nums">{fmtVnd(Number(v))}</span>
                      </span>
                    )}
                  />
                }
              />
              {summary.currentRate > 0 && (
                <ReferenceLine
                  ifOverflow="extendDomain"
                  y={summary.currentRate}
                  stroke="var(--chart-5)"
                  strokeDasharray="4 4"
                  label={{ value: "Current", position: "insideTopLeft", fill: "var(--muted-foreground)", fontSize: 11 }}
                />
              )}
              <Line dataKey="rate" type="monotone" stroke="var(--color-rate)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
              <Line dataKey="avg" type="monotone" stroke="var(--color-avg)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card className="lg:col-span-4 lg:min-h-0">
        <CardHeader>
          <CardTitle>Monthly inflow</CardTitle>
          <CardDescription>VND deposited per month</CardDescription>
        </CardHeader>
        <CardContent className="lg:min-h-0 lg:flex-1">
          <ChartContainer config={monthlyConfig} className="private-axis aspect-auto h-56 w-full lg:h-full lg:min-h-32">
            <BarChart data={monthly} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                tickFormatter={(m: string) => `${m.slice(5)}/${m.slice(2, 4)}`}
              />
              <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={fmtCompact} />
              <ChartTooltip content={<ChartTooltipContent formatter={(v) => <Private>{fmtVnd(Number(v))}</Private>} />} />
              <Bar dataKey="vnd" fill="var(--color-vnd)" radius={4} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {side && <div className="md:col-span-2 lg:col-span-4 lg:min-h-0">{side}</div>}
    </div>
  )
}

function cumulative(transactions: Transaction[]) {
  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date))
  const out: { date: string; usdt: number; vnd: number; rate: number; avg: number }[] = []
  let vnd = 0
  let usdt = 0
  for (const t of sorted) {
    vnd += t.valueVnd
    usdt += t.valueUsdt
    out.push({ date: t.date, usdt, vnd, rate: t.rate, avg: usdt ? vnd / usdt : 0 })
  }
  return out
}

/** One point per transaction day and per snapshot day: USDT bought so far + real holding (snapshot days only). */
function growthSeries(transactions: Transaction[], history: DailySnapshot[]) {
  const bought = cumulative(transactions)
  const held = new Map(history.map((h) => [h.date, h.holdingUsdt]))
  const dates = [...new Set([...bought.map((b) => b.date), ...held.keys()])].sort()
  const out: { date: string; usdt: number; holding?: number }[] = []
  let i = 0
  let usdt = 0
  for (const date of dates) {
    while (i < bought.length && bought[i].date <= date) usdt = bought[i++].usdt
    out.push({ date, usdt, holding: held.get(date) })
  }
  return out
}
