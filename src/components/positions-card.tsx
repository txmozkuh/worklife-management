import { LiveStatus } from "@/components/live-status"
import { Private } from "@/components/private-value"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import type { Position } from "@/lib/okx"
import { fmtUsdt } from "@/lib/portfolio"
import { cn } from "@/lib/utils"

const pct = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1, signDisplay: "always" })
const usd = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 })
/** more decimals for cheaper coins */
const px = (n: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: n >= 10000 ? 0 : n >= 1000 ? 1 : n >= 1 ? 3 : 6 }).format(n)

/**
 * Open OKX positions. The list scrolls inside the card, so the card never makes the KPI row taller:
 * two positions fill the visible area, more scroll.
 */
export function PositionsCard({ positions }: { positions: Position[] | null }) {
  const total = positions?.reduce((a, p) => a + p.upl, 0) ?? 0
  return (
    <Card size="sm" className="min-h-0">
      <CardHeader>
        <CardDescription className="flex items-center justify-between gap-2">
          <span>
            Current positions
            {positions && positions.length > 0 && (
              <>
                {" · "}
                <span className={cn("font-medium tabular-nums", total >= 0 ? "text-emerald-500" : "text-red-500")}>
                  <Private>
                    {total >= 0 ? "+" : ""}
                    {fmtUsdt(total)}
                  </Private>
                </span>
              </>
            )}
          </span>
          <LiveStatus source="OKX" live={positions !== null} />
        </CardDescription>
      </CardHeader>
      <CardContent className="relative min-h-28 flex-1 px-0 lg:min-h-0">
        {/* absolutely positioned → the list's height never pushes the row taller */}
        <div className="absolute inset-0 overflow-y-auto overscroll-contain px-(--card-spacing)">
          {positions === null ? (
            <Empty>Positions unavailable — OKX isn&apos;t connected.</Empty>
          ) : positions.length === 0 ? (
            <Empty>No open positions.</Empty>
          ) : (
            positions.map((p) => <PositionRow key={`${p.instId}-${p.side}`} p={p} />)
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="flex h-full items-center justify-center text-xs text-muted-foreground">{children}</p>
}

function PositionRow({ p }: { p: Position }) {
  const [base, , kind] = p.instId.split("-")
  const up = p.upl >= 0
  const long = p.side === "long"
  return (
    // h-1/2 of the scroll area → exactly two rows visible
    <div
      className="flex h-1/2 min-h-10 flex-col justify-center gap-0.5 border-b text-xs last:border-b-0"
      title={`${p.instId} · PNL in ${p.ccy} · ${p.size} contracts · ${p.mgnMode}${p.liqPx ? ` · liq. ${px(p.liqPx)}` : ""}`}
    >
      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
        <span className="flex items-center gap-1.5">
          <span className="text-sm font-semibold">{base}</span>
          <span
            className={cn(
              "rounded px-1 py-px text-[10px] font-medium",
              long ? "bg-emerald-500/15 text-emerald-500" : "bg-red-500/15 text-red-500"
            )}
          >
            {long ? "Long" : "Short"} {p.lever}x
          </span>
          {kind === "SWAP" && <span className="hidden text-muted-foreground 2xl:inline">Perp</span>}
        </span>
        <span className={cn("text-sm font-medium tabular-nums", up ? "text-emerald-500" : "text-red-500")}>
          <Private>
            {up ? "+" : ""}
            {fmtUsdt(p.upl)}
          </Private>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 whitespace-nowrap text-muted-foreground tabular-nums">
        <span>
          {px(p.avgPx)} → {px(p.markPx)}
        </span>
        <span>
          <span className={up ? "text-emerald-500" : "text-red-500"}>{pct.format(p.uplRatio * 100)}%</span>
          <span className="hidden xl:inline">
            {" · "}
            <Private>{usd.format(p.notionalUsd)} $</Private>
          </span>
        </span>
      </div>
    </div>
  )
}
