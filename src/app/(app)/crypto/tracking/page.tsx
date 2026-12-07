import { Suspense } from "react"
import { AutoRefresh } from "@/components/auto-refresh"
import { Private } from "@/components/private-value"
import { OrdersTable } from "@/components/tracking/orders-table"
import { fmtSigned, tone } from "@/components/tracking/shared"
import { SpotHistoryTable } from "@/components/tracking/spot-history-table"
import { SpotPositionsTable } from "@/components/tracking/spot-positions-table"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { loadTracking } from "@/lib/load-tracking"
import { fmtUsdt } from "@/lib/portfolio"
import { cn } from "@/lib/utils"

export default function TrackingPage() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tracking</h1>
          <p className="text-sm text-muted-foreground">Your OKX spot positions, closed positions and orders</p>
        </div>
        <AutoRefresh />
      </div>
      <Suspense fallback={<TrackingSkeleton />}>
        <Tracking />
      </Suspense>
    </>
  )
}

async function Tracking() {
  const data = await loadTracking()
  if (!data.configured) {
    return (
      <div className="rounded-lg border p-4 text-sm">
        <p className="font-medium">OKX isn&apos;t connected</p>
        <p className="mt-1 text-muted-foreground">
          Add a read-only key (OKX_API_KEY, OKX_API_SECRET, OKX_API_PASSPHRASE) to <code>.env</code> to see your spot
          positions and orders.
        </p>
      </div>
    )
  }
  const { holdings, openOrders, orderHistory, history } = data
  const h = holdings.ok ? holdings.value : { holdings: [], dust: 0, cashUsd: 0 }
  const value = h.holdings.reduce((a, x) => a + x.valueUsd, 0)
  const upl = h.holdings.reduce((a, x) => a + (x.upl ?? 0), 0)
  const realized = history.ok ? history.value.reduce((a, r) => a + (r.pnl ?? 0), 0) : null
  const open = openOrders.ok ? openOrders.value : []

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Spot value" unit="USDT" value={holdings.ok ? value : null} />
        <Kpi label="Unrealized PNL" unit="USDT" value={holdings.ok ? upl : null} signed />
        <Kpi label="Realized PNL · 3 months" unit="USDT" value={realized} signed />
        <Kpi
          label="Open orders"
          value={openOrders.ok ? open.length : null}
          plain
          sub={
            openOrders.ok && open.length > 0
              ? `${open.filter((o) => o.side === "buy").length} buy · ${open.filter((o) => o.side === "sell").length} sell`
              : undefined
          }
        />
      </div>
      <SpotPositionsTable
        holdings={h.holdings}
        dust={h.dust}
        cashUsd={h.cashUsd}
        error={holdings.ok ? undefined : holdings.error}
      />
      <OrdersTable
        open={open}
        history={orderHistory.ok ? orderHistory.value : []}
        openError={openOrders.ok ? undefined : openOrders.error}
        historyError={orderHistory.ok ? undefined : orderHistory.error}
      />
      <SpotHistoryTable rows={history.ok ? history.value : []} error={history.ok ? undefined : history.error} />
    </>
  )
}

function Kpi({
  label,
  value,
  unit,
  signed,
  plain,
  sub,
}: {
  label: string
  value: number | null
  unit?: string
  signed?: boolean
  /** a count, not money: not hidden by the eye button */
  plain?: boolean
  sub?: string
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent>
        {value == null ? (
          <p className="text-2xl font-semibold text-muted-foreground">—</p>
        ) : (
          <p className={cn("text-2xl font-semibold tabular-nums", signed && tone(value))}>
            {plain ? value : <Private>{signed ? fmtSigned(value) : fmtUsdt(value)}</Private>}
            {unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}
          </p>
        )}
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}

function TrackingSkeleton() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-80" />
      <Skeleton className="h-96" />
      <Skeleton className="h-80" />
    </>
  )
}
