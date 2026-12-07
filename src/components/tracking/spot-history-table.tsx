"use client"

import { useState } from "react"
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react"
import { Private } from "@/components/private-value"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ClosedSpotPosition } from "@/lib/okx-spot"
import { CoinAvatar, EmptyRow, fmtAmt, fmtDateTime, fmtPx, fmtSigned, headRow, Pnl, SectionHeader, tone } from "./shared"

const PAGE = 10

/** Closed spot positions rebuilt from the last 3 months of fills. */
export function SpotHistoryTable({ rows, error }: { rows: ClosedSpotPosition[]; error?: string }) {
  const [visible, setVisible] = useState(PAGE)
  const shown = rows.slice(0, visible)
  const realized = rows.reduce((a, r) => a + (r.pnl ?? 0), 0)
  const wins = rows.filter((r) => (r.pnl ?? 0) > 0).length
  const known = rows.filter((r) => r.pnl != null).length
  return (
    <Card className="gap-0 py-0">
      <SectionHeader
        title="Spot position history"
        error={error}
        description={error ?? "Positions you bought and sold off, last 3 months, rebuilt from your fills"}
      >
        {rows.length > 0 && (
          <div className="flex gap-4 text-right text-xs tabular-nums">
            <div>
              <div className="text-muted-foreground">Realized PNL</div>
              <div className={`text-sm font-semibold ${tone(realized)}`}>
                <Private>{fmtSigned(realized)}</Private> USDT
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Win rate</div>
              <div className="text-sm font-semibold">{known ? Math.round((wins / known) * 100) : 0}%</div>
            </div>
          </div>
        )}
      </SectionHeader>
      <Table>
        <TableHeader>
          <TableRow className={headRow}>
            <TableHead>Asset</TableHead>
            <TableHead>Opened → closed</TableHead>
            <TableHead className="text-right">Bought</TableHead>
            <TableHead className="text-right">Avg buy</TableHead>
            <TableHead className="text-right">Sold</TableHead>
            <TableHead className="text-right">Avg sell</TableHead>
            <TableHead className="text-right">Realized PNL</TableHead>
            <TableHead className="text-right">Trades</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <EmptyRow colSpan={8}>{error ? "History unavailable." : "No closed spot positions in the last 3 months."}</EmptyRow>
          )}
          {shown.map((r) => (
            <TableRow key={r.id} className="tabular-nums">
              <TableCell>
                <div className="flex items-center gap-3">
                  <CoinAvatar ccy={r.ccy} className="size-7" />
                  <span className="font-semibold">{r.instId.replace("-", "/")}</span>
                </div>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                <div>{r.avgBuy == null ? "before window" : fmtDateTime(r.openedAt)}</div>
                <div>→ {fmtDateTime(r.closedAt)}</div>
              </TableCell>
              <TableCell className="text-right">
                {r.bought ? <Private>{fmtAmt(r.bought)}</Private> : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-right">
                {r.avgBuy == null ? <span className="text-muted-foreground" title="Bought before OKX's 3-month fill history">unknown</span> : fmtPx(r.avgBuy)}
              </TableCell>
              <TableCell className="text-right">
                <Private>{fmtAmt(r.sold)}</Private>
              </TableCell>
              <TableCell className="text-right">{fmtPx(r.avgSell)}</TableCell>
              <TableCell className="text-right">
                <Pnl value={r.pnl} ratio={r.pnlRatio} />
              </TableCell>
              <TableCell className="text-right text-muted-foreground">{r.trades}</TableCell>
            </TableRow>
          ))}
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
