"use client"

import { useMemo, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Private } from "@/components/private-value"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ClosedDay } from "@/lib/okx"
import { fmtDate, fmtUsdt, toIso, type DateRange } from "@/lib/portfolio"
import { cn } from "@/lib/utils"

/** months shown side by side */
const MONTHS = 3
const pct = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1, signDisplay: "always" })
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" })
const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short" })
const monthShortYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" })
const dayName = new Intl.DateTimeFormat("en-GB", { weekday: "short" })

const date = (iso: string) => new Date(`${iso}T00:00:00`)
const addDays = (iso: string, n: number) => {
  const d = date(iso)
  d.setDate(d.getDate() + n)
  return toIso(d)
}
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`
const monthEnd = (iso: string) => {
  const d = date(monthStart(iso))
  d.setMonth(d.getMonth() + 1, 0)
  return toIso(d)
}
const daysBetween = (a: string, b: string) => Math.round((date(b).getTime() - date(a).getTime()) / 86_400_000) + 1

/** from/to: days that count (inside the filter). gridFrom/gridTo: days drawn (the whole month). */
type Page = { from: string; to: string; gridFrom: string; gridTo: string; label: string }

/**
 * Daily ROI of closed OKX positions, GitHub-contribution style: one square per day,
 * green for a profitable day, red for a losing one, grey when nothing closed.
 * Follows the time filter; a range longer than a month is shown as calendar months, three at a time.
 */
export function DailyRoiCard({ days, range }: { days: ClosedDay[] | null; range: DateRange }) {
  const byDate = useMemo(() => new Map(days?.map((d) => [d.date, d])), [days])

  // pages: the whole range if it fits in a month, otherwise one per calendar month (newest last)
  const pages = useMemo<Page[]>(() => {
    const today = toIso(new Date())
    const end = range.to && range.to < today ? range.to : today
    const start = range.from ?? days?.[0]?.date ?? monthStart(end)
    if (start > end) return [{ from: end, to: end, gridFrom: end, gridTo: end, label: fmtDate(end) }]
    if (range.from && daysBetween(start, end) <= 31) {
      const label = `${fmtDate(start).slice(0, 5)} – ${fmtDate(end).slice(0, 5)}`
      return [{ from: start, to: end, gridFrom: start, gridTo: end, label }]
    }
    const out: Page[] = []
    for (let m = monthStart(start); m <= end; m = addDays(monthEnd(m), 1)) {
      out.push({
        from: m < start ? start : m,
        to: monthEnd(m) > end ? end : monthEnd(m),
        gridFrom: m,
        gridTo: monthEnd(m),
        label: monthName.format(date(m)),
      })
    }
    return out
  }, [range, days])

  // up to MONTHS pages side by side, the newest on the right. `back` counts from the end,
  // so a refresh or new data keeps you on the latest month.
  const [back, setBack] = useState(0)
  const last = Math.max(0, pages.length - 1 - Math.min(back, pages.length - 1))
  const first = Math.max(0, last - MONTHS + 1)
  const visible = pages.slice(first, last + 1)

  const grids = useMemo(
    () =>
      visible.map((page) => {
        const n = daysBetween(page.gridFrom, page.gridTo)
        const lead = (date(page.gridFrom).getDay() + 6) % 7 // Monday first
        const cells = [
          ...Array.from({ length: lead }, () => null),
          ...Array.from({ length: n }, (_, i) => addDays(page.gridFrom, i)),
        ]
        return { page, cells }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages, first, last],
  )
  const rows = Math.max(...grids.map((g) => Math.ceil(g.cells.length / 7)))
  const m = grids.length

  const totals = useMemo(() => {
    let pnl = 0
    let margin = 0
    let green = 0
    let red = 0
    for (const { page, cells } of grids)
      for (const iso of cells) {
        const d = iso && iso >= page.from && iso <= page.to && byDate.get(iso)
        if (!d) continue
        pnl += d.pnl
        margin += d.margin
        if (d.pnl > 0) green++
        else if (d.pnl < 0) red++
      }
    return { pnl, roi: margin ? pnl / margin : 0, green, red }
  }, [grids, byDate])

  const label =
    m === 1
      ? visible[0].label
      : visible[0].gridFrom.slice(0, 4) === visible[m - 1].gridFrom.slice(0, 4)
        ? `${monthShort.format(date(visible[0].gridFrom))} – ${visible[m - 1].label}`
        : `${monthShortYear.format(date(visible[0].gridFrom))} – ${monthShortYear.format(date(visible[m - 1].gridFrom))}`

  return (
    <Card className="md:col-span-2 lg:col-span-4 lg:min-h-0">
      <CardHeader>
        <CardTitle>Daily ROI</CardTitle>
        <CardDescription className="tabular-nums">Closed positions · {label}</CardDescription>
        {pages.length > MONTHS && (
          <CardAction className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              disabled={first === 0}
              onClick={() => setBack(pages.length - last)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              disabled={last === pages.length - 1}
              onClick={() => setBack(pages.length - 2 - last)}
            >
              <ChevronRightIcon />
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex h-56 flex-col gap-3 lg:h-auto lg:min-h-0 lg:flex-1">
        {days === null ? (
          <p className="flex flex-1 items-center justify-center text-center text-xs text-muted-foreground">
            Daily ROI unavailable — OKX isn&apos;t connected.
          </p>
        ) : (
          // squares sized to the space the row gives: min(width / all columns, height / rows)
          <div className="relative min-h-0 flex-1" style={{ containerType: "size" }}>
            <div
              className="flex h-full items-center justify-center gap-3"
              style={
                {
                  "--gap": "3px",
                  "--cell": `min(calc((100cqw - ${6 * m} * var(--gap) - ${m - 1} * 0.75rem) / ${7 * m}), calc((100cqh - 1rem - ${rows} * var(--gap)) / ${rows}))`,
                } as React.CSSProperties
              }
            >
              {grids.map(({ page, cells }) => (
                <div
                  key={page.gridFrom}
                  className="grid gap-(--gap)"
                  style={{
                    gridTemplateColumns: "repeat(7, var(--cell))",
                    gridTemplateRows: `1rem repeat(${rows}, var(--cell))`,
                  }}
                >
                  <span className="col-span-7 truncate text-[11px] leading-none text-muted-foreground">
                    {m > 1 || page.gridFrom.endsWith("-01") ? monthShort.format(date(page.gridFrom)) : ""}
                  </span>
                  {cells.map((iso, i) =>
                    !iso ? (
                      <span key={`lead-${i}`} />
                    ) : iso < page.from || iso > page.to ? (
                      // outside the filter, or still to come: drawn faint so every month keeps its shape
                      <span key={iso} className="rounded-[min(25%,4px)] bg-muted/40" />
                    ) : (
                      <DayCell key={iso} iso={iso} day={byDate.get(iso)} />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {days !== null && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>
              <span className={cn("font-medium", tone(totals.pnl))}>
                <Private>
                  {totals.pnl > 0 ? "+" : ""}
                  {fmtUsdt(totals.pnl)} USDT
                </Private>
              </span>
              {totals.roi !== 0 && ` · ${pct.format(totals.roi * 100)}%`}
            </span>
            <span>
              <span className="text-emerald-500">{totals.green}</span> green ·{" "}
              <span className="text-red-500">{totals.red}</span> red
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const tone = (n: number) => (n > 0 ? "text-emerald-500" : n < 0 ? "text-red-500" : "text-foreground")

/** 4 shades each way, by size of the day's ROI */
function shade(d: ClosedDay | undefined) {
  if (!d || d.pnl === 0) return "bg-muted"
  const roi = Math.abs(d.margin ? d.pnl / d.margin : 0)
  const level = roi >= 1 ? 3 : roi >= 0.5 ? 2 : roi >= 0.15 ? 1 : 0
  return d.pnl > 0
    ? ["bg-emerald-500/30", "bg-emerald-500/55", "bg-emerald-500/80", "bg-emerald-500"][level]
    : ["bg-red-500/30", "bg-red-500/55", "bg-red-500/80", "bg-red-500"][level]
}

function DayCell({ iso, day }: { iso: string; day: ClosedDay | undefined }) {
  const today = iso === toIso(new Date())
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          aria-label={`${fmtDate(iso)}: ${day ? (day.pnl > 0 ? "profit" : day.pnl < 0 ? "loss" : "even") : "no closed positions"}`}
          className={cn(
            "rounded-[min(25%,4px)] outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring",
            shade(day),
            today && "ring-1 ring-foreground/40",
          )}
        />
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5 tabular-nums">
        <div className="font-medium">
          {dayName.format(date(iso))}, {fmtDate(iso)}
        </div>
        {day ? (
          <>
            <div>
              ROI{" "}
              <span className="font-semibold">{day.margin ? `${pct.format((day.pnl / day.margin) * 100)}%` : "—"}</span>
            </div>
            <div>
              PNL{" "}
              <Private>
                {day.pnl > 0 ? "+" : ""}
                {fmtUsdt(day.pnl)} USDT
              </Private>
            </div>
            <div className="opacity-70">
              {day.trades} closed · {day.wins} won
            </div>
          </>
        ) : (
          <div className="opacity-70">No closed positions</div>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
