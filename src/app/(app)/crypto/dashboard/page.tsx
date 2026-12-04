import { Suspense } from "react"
import { PlusIcon } from "lucide-react"
import { InvestedCard } from "@/components/invested-card"
import { P2PSyncDialog } from "@/components/p2p-sync-dialog"
import { SyncSheetButton } from "@/components/sheet-sync"
import { ButtonGroup } from "@/components/ui/button-group"
import { RateCard } from "@/components/rate-card"
import { SheetError } from "@/components/sheet-error"
import { TransactionDialog } from "@/components/transaction-dialog"
import { TransactionsTable } from "@/components/transactions-table"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { loadPortfolio } from "@/lib/load-portfolio"

export default function DashboardPage() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Every inflow record in the “Deposit” tab</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonGroup aria-label="Sync">
            <SyncSheetButton />
            <P2PSyncDialog />
          </ButtonGroup>
          <TransactionDialog
            trigger={
              <Button>
                <PlusIcon /> Add transaction
              </Button>
            }
          />
        </div>
      </div>
      <Suspense
        fallback={
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-52" />
              <Skeleton className="h-52" />
            </div>
            <Skeleton className="h-[560px]" />
          </>
        }
      >
        <Records />
      </Suspense>
    </>
  )
}

async function Records() {
  const data = await loadPortfolio()
  if (!data.ok) return <SheetError error={data.error} />
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <InvestedCard summary={data.summary} count={data.transactions.length} />
        <RateCard summary={data.summary} inputs={data.inputs} rate={data.rate} />
      </div>
      <TransactionsTable transactions={data.transactions} />
    </>
  )
}
