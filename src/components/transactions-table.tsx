"use client"

import { useMemo, useState, useTransition } from "react"
import { Private } from "@/components/private-value"
import { useRouter } from "next/navigation"
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"
import { deleteTransaction } from "@/app/actions"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TransactionDialog } from "@/components/transaction-dialog"
import { fmtDate, fmtUsdt, fmtVnd, type Transaction } from "@/lib/portfolio"
import { cn } from "@/lib/utils"

const PAGE_SIZE = 10

type SortKey = "date" | "valueVnd" | "valueUsdt"
type Sort = { key: SortKey; dir: "asc" | "desc" } | null

function SortHeader({
  label,
  k,
  sort,
  onSort,
  align = "right",
}: {
  label: string
  k: SortKey
  sort: Sort
  onSort: (k: SortKey) => void
  align?: "left" | "center" | "right"
}) {
  const active = sort?.key === k
  const Icon = !active ? ArrowUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon
  return (
    <TableHead
      className={cn(align === "right" && "text-right", align === "center" && "text-center")}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onSort(k)}
        className={cn(
          "font-semibold text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground",
          align === "right" && "-mr-2.5",
          align === "left" && "-ml-2.5",
        )}
      >
        {label}
        <Icon className={cn("size-3.5", !active && "opacity-60")} />
      </Button>
    </TableHead>
  )
}

export function TransactionsTable({ transactions }: { transactions: Transaction[] }) {
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [sort, setSort] = useState<Sort>(null)

  // click cycles: ascending → descending → sheet order
  const onSort = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null))

  const sorted = useMemo(() => {
    if (!sort) return transactions
    const m = sort.dir === "asc" ? 1 : -1
    return [...transactions].sort((a, b) => {
      const x = a[sort.key]
      const y = b[sort.key]
      return (typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)) * m
    })
  }, [transactions, sort])

  const shown = sorted.slice(0, visible)
  const remaining = transactions.length - shown.length
  const router = useRouter()
  const [toDelete, setToDelete] = useState<Transaction | null>(null)
  const [deleting, startDelete] = useTransition()

  const totalVnd = transactions.reduce((a, t) => a + t.valueVnd, 0)
  const totalUsdt = transactions.reduce((a, t) => a + t.valueUsdt, 0)

  const confirmDelete = () =>
    startDelete(async () => {
      if (!toDelete) return
      const res = await deleteTransaction(toDelete.row)
      if (!res.ok) toast.error(res.error)
      else toast.success(`Transaction of ${fmtDate(toDelete.date)} deleted from sheet`)
      setToDelete(null)
      router.refresh()
    })

  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">Inflow</h2>
        <span className="text-xs text-muted-foreground">
          Showing {shown.length} of {transactions.length}
        </span>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-header hover:bg-header [&>th]:font-semibold [&>th]:text-header-foreground">
            <TableHead className="w-12 text-center">No</TableHead>
            <SortHeader label="Date" k="date" sort={sort} onSort={onSort} align="center" />
            <TableHead className="text-center">Type</TableHead>
            <TableHead className="text-right">Exchange rate</TableHead>
            <SortHeader label="Value (VND)" k="valueVnd" sort={sort} onSort={onSort} />
            <SortHeader label="Value (USDT)" k="valueUsdt" sort={sort} onSort={onSort} />
            <TableHead className="w-20" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                No transactions yet.
              </TableCell>
            </TableRow>
          )}
          {shown.map((t, i) => (
            <TableRow key={t.row} className="tabular-nums">
              <TableCell className="bg-header/10 text-center font-medium">{i + 1}</TableCell>
              <TableCell className="text-center">{fmtDate(t.date)}</TableCell>
              <TableCell className="text-center">
                <Badge className="min-w-16">{t.type}</Badge>
              </TableCell>
              <TableCell className="text-right">{fmtVnd(t.rate)}</TableCell>
              <TableCell className="text-right">
                <Private>{fmtVnd(t.valueVnd)}</Private>
              </TableCell>
              <TableCell className="text-right font-medium">
                <Private>{fmtUsdt(t.valueUsdt)}</Private>
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  <TransactionDialog
                    tx={t}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label="Edit">
                        <PencilIcon />
                      </Button>
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setToDelete(t)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        {transactions.length > 0 && (
          <TableFooter>
            <TableRow className="tabular-nums">
              <TableCell colSpan={4} className="font-semibold">
                Total
              </TableCell>
              <TableCell className="text-right font-semibold">
                <Private>{fmtVnd(totalVnd)}</Private>
              </TableCell>
              <TableCell className="text-right font-semibold">
                <Private>{fmtUsdt(totalUsdt)}</Private>
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        )}
      </Table>

      {transactions.length > PAGE_SIZE && (
        <div className="flex justify-center border-t p-3">
          {remaining > 0 ? (
            <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              <ChevronDownIcon /> Show more ({remaining} left)
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setVisible(PAGE_SIZE)}>
              <ChevronUpIcon /> Show less
            </Button>
          )}
        </div>
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete this transaction?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be removed from your Google Sheet. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {toDelete && (
            <dl className="grid gap-1.5 rounded-lg bg-muted/50 p-3 text-sm">
              {[
                ["Date", fmtDate(toDelete.date)],
                ["Type", toDelete.type],
                ["Value (VND)", fmtVnd(toDelete.valueVnd)],
                ["Value (USDT)", fmtUsdt(toDelete.valueUsdt)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                e.preventDefault()
                confirmDelete()
              }}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete transaction"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
