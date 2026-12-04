import { Suspense } from "react"
import { OverviewContent } from "@/components/overview-content"
import { SheetError } from "@/components/sheet-error"
import { Skeleton } from "@/components/ui/skeleton"
import { loadPortfolio } from "@/lib/load-portfolio"

export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  )
}

async function Overview() {
  const data = await loadPortfolio()
  if (!data.ok) return <SheetError error={data.error} />
  return (
    <OverviewContent
      transactions={data.transactions}
      summary={data.summary}
      holding={data.holding}
      tickers={data.tickers}
      positions={data.positions}
      closedDays={data.closedDays}
      history={data.history}
    />
  )
}

function OverviewSkeleton() {
  return (
    <>
      <Skeleton className="h-14 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    </>
  )
}
