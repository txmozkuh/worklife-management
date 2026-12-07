"use client"

import { useMemo, useState } from "react"
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react"
import { Private } from "@/components/private-value"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { SpotOrder } from "@/lib/okx-spot"
import { fmtUsdt } from "@/lib/portfolio"
import { cn } from "@/lib/utils"
import { EmptyRow, fmtAmt, fmtDateTime, fmtPx, headRow, SectionHeader, SideBadge } from "./shared"

const PAGE = 15

type View = "open" | "history"
type Filter = "all" | "filled" | "canceled" | "buy" | "sell"

const STATE: Record<string, { label: string; className: string }> = {
  live: { label: "Open", className: "bg-sky-500/15 text-sky-500" },
  partially_filled: { label: "Partially filled", className: "bg-amber-500/15 text-amber-500" },
  filled: { label: "Filled", className: "bg-emerald-500/15 text-emerald-500" },
  canceled: { label: "Canceled", className: "bg-muted text-muted-foreground" },
  mmp_canceled: { label: "Canceled", className: "bg-muted text-muted-foreground" },
}

const TYPE: Record<string, string> = {
  market: "Market",
  limit: "Limit",
  post_only: "Post only",
  fok: "FOK",
  ioc: "IOC",
  optimal_limit_ioc: "Market (IOC)",
}

/** Open spot orders and the last 3 months of finished ones. */
export function OrdersTable({
  open,
  history,
  openError,
  historyError,
}: {
  open: SpotOrder[]
  history: SpotOrder[]
  openError?: string
  historyError?: string
}) {
  const [view, setView] = useState<View>(open.length ? "open" : "history")
  const [filter, setFilter] = useState<Filter>("all")
  const [visible, setVisible] = useState(PAGE)

  const rows = useMemo(() => {
    const list = view === "open" ? open : history
    if (filter === "all") return list
    if (filter === "buy" || filter === "sell") return list.filter((o) => o.side === filter)
    if (filter === "canceled") return list.filter((o) => o.state.endsWith("canceled"))
    return list.filter((o) => o.state === filter)
  }, [view, filter, open, history])
  const shown = rows.slice(0, visible)
  const error = view === "open" ? openError : historyError
  const filters: Filter[] = view === "open" ? ["all", "buy", "sell"] : ["all", "filled", "canceled", "buy", "sell"]

  return (
    <Card className="gap-0 py-0">
      <SectionHeader
        title="Spot orders"
        error={error}
        description={error ?? (view === "open" ? "Orders waiting to fill" : "Filled and canceled orders, last 3 months")}
      >
        <div className="flex flex-wrap gap-2">
          <ButtonGroup aria-label="Orders">
            {(["open", "history"] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? "default" : "outline"}
                onClick={() => {
                  setView(v)
                  setFilter("all")
                  setVisible(PAGE)
                }}
              >
                {v === "open" ? `Open (${open.length})` : `History (${history.length})`}
              </Button>
            ))}
          </ButtonGroup>
          <ButtonGroup aria-label="Filter">
            {filters.map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? "secondary" : "ghost"}
                onClick={() => {
                  setFilter(f)
                  setVisible(PAGE)
                }}
                className="capitalize"
              >
                {f}
              </Button>
            ))}
          </ButtonGroup>
        </div>
      </SectionHeader>
      <Table>
        <TableHeader>
          <TableRow className={headRow}>
            <TableHead>{view === "open" ? "Placed" : "Updated"}</TableHead>
            <TableHead>Pair</TableHead>
            <TableHead>Side</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Filled / size</TableHead>
            <TableHead className="text-right">Avg fill</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Fee</TableHead>
            <TableHead className="text-center">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <EmptyRow colSpan={10}>
              {error ? "Orders unavailable." : view === "open" ? "No open orders." : "No orders match."}
            </EmptyRow>
          )}
          {shown.map((o) => {
            const [base, quote] = o.instId.split("-")
            const st = STATE[o.state] ?? { label: o.state, className: "bg-muted text-muted-foreground" }
            const filledPct = o.szCcy === base && o.sz ? o.filled / o.sz : null
            return (
              <TableRow key={o.ordId} className="tabular-nums">
                <TableCell className="text-xs text-muted-foreground">
                  {fmtDateTime(view === "open" ? o.createdAt : o.updatedAt)}
                </TableCell>
                <TableCell className="font-semibold">
                  {base}
                  <span className="text-muted-foreground">/{quote}</span>
                </TableCell>
                <TableCell>
                  <SideBadge side={o.side} />
                </TableCell>
                <TableCell className="text-muted-foreground">{TYPE[o.ordType] ?? o.ordType}</TableCell>
                <TableCell className="text-right">{o.px ? fmtPx(o.px) : <span className="text-muted-foreground">Market</span>}</TableCell>
                <TableCell className="text-right">
                  <div>
                    <Private>{fmtAmt(o.filled)}</Private>
                    <span className="text-muted-foreground">
                      {" / "}
                      <Private>{fmtAmt(o.sz)}</Private> {o.szCcy}
                    </span>
                  </div>
                  {filledPct != null && view === "open" && (
                    <div className="ml-auto mt-1 h-1 w-24 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-primary" style={{ width: `${Math.min(filledPct, 1) * 100}%` }} />
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">{o.avgPx ? fmtPx(o.avgPx) : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-right font-medium">
                  {o.total ? (
                    <>
                      <Private>{fmtUsdt(o.total)}</Private> <span className="text-xs text-muted-foreground">{quote}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {o.fee ? `${fmtAmt(Math.abs(o.fee))} ${o.feeCcy}` : "—"}
                </TableCell>
                <TableCell className="text-center">
                  <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", st.className)}>{st.label}</span>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {rows.length > PAGE && (
        <div className="flex justify-center border-t p-3">
          {visible < rows.length ? (
            <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
              <ChevronDownIcon /> Show more ({rows.length - visible} left)
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setVisible(PAGE)}>
              <ChevronUpIcon /> Show less
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
