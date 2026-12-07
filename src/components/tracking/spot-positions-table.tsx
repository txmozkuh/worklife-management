import { Private } from "@/components/private-value"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { SpotHolding } from "@/lib/okx-spot"
import { fmtUsdt } from "@/lib/portfolio"
import { cn } from "@/lib/utils"
import { CoinAvatar, EmptyRow, fmtAmt, fmtPx, fmtSignedPct, headRow, Pnl, SectionHeader, tone } from "./shared"

/** Current spot holdings in the trading account, one row per coin, biggest first. */
export function SpotPositionsTable({
  holdings,
  dust,
  cashUsd,
  error,
}: {
  holdings: SpotHolding[]
  dust: number
  cashUsd: number
  error?: string
}) {
  const total = holdings.reduce((a, h) => a + h.valueUsd, 0)
  const upl = holdings.reduce((a, h) => a + (h.upl ?? 0), 0)
  const cost = holdings.reduce((a, h) => a + (h.avgCost ? h.avgCost * h.amount : 0), 0)
  return (
    <Card className="gap-0 py-0">
      <SectionHeader
        title="Current spot positions"
        error={error}
        description={
          error ? (
            error
          ) : (
            <>
              Trading account · {holdings.length} coin{holdings.length === 1 ? "" : "s"}
              {dust > 0 && ` · ${dust} under 1 USD hidden`}
              {" · "}Stablecoins <Private>{fmtUsdt(cashUsd)}</Private> USDT
            </>
          )
        }
      />
      <Table>
        <TableHeader>
          <TableRow className={headRow}>
            <TableHead>Asset</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Avg cost</TableHead>
            <TableHead className="text-right">Price · 24h</TableHead>
            <TableHead className="min-w-40 text-right">Value (USDT)</TableHead>
            <TableHead className="text-right">Unrealized PNL</TableHead>
            <TableHead className="text-right">Total PNL</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {holdings.length === 0 && (
            <EmptyRow colSpan={7}>{error ? "Spot positions unavailable." : "No spot positions."}</EmptyRow>
          )}
          {holdings.map((h) => {
            const share = total ? h.valueUsd / total : 0
            return (
              <TableRow key={h.ccy} className="tabular-nums">
                <TableCell>
                  <div className="flex items-center gap-3">
                    <CoinAvatar ccy={h.ccy} />
                    <div className="leading-tight">
                      <div className="font-semibold">{h.ccy}</div>
                      <div className="text-xs text-muted-foreground">{h.ccy}/USDT</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="font-medium">
                    <Private>{fmtAmt(h.amount)}</Private>
                  </div>
                  {h.frozen > 0 && (
                    <div className="text-xs text-muted-foreground">
                      <Private>{fmtAmt(h.frozen)}</Private> in orders
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">{h.avgCost ? fmtPx(h.avgCost) : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-right">
                  <div className="font-medium">{fmtPx(h.price)}</div>
                  <div className={cn("text-xs", tone(h.change24h))}>{fmtSignedPct(h.change24h)}</div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="font-medium">
                    <Private>{fmtUsdt(h.valueUsd)}</Private>
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                    </span>
                    <span className="w-12">{(share * 100).toFixed(1)}%</span>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Pnl value={h.upl} ratio={h.uplRatio} />
                </TableCell>
                <TableCell className="text-right">
                  <Pnl value={h.totalPnl} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        {holdings.length > 0 && (
          <TableFooter>
            <TableRow className="tabular-nums">
              <TableCell colSpan={4} className="font-semibold">
                Total
              </TableCell>
              <TableCell className="text-right font-semibold">
                <Private>{fmtUsdt(total)}</Private>
              </TableCell>
              <TableCell className="text-right">
                <Pnl value={upl} ratio={cost ? upl / cost : null} />
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </Card>
  )
}
