"use client"

import { useState, useTransition, type ReactElement } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createTransaction, updateTransaction } from "@/app/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TX_TYPES, fmtDate, fmtUsdt, type Transaction } from "@/lib/portfolio"

const today = () => new Date().toISOString().slice(0, 10)

export function TransactionDialog({ trigger, tx }: { trigger: ReactElement; tx?: Transaction }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [form, setForm] = useState(() => initial(tx, ""))

  const rate = Number(form.rate)
  const vnd = Number(form.valueVnd)
  const usdt = rate > 0 && vnd > 0 ? vnd / rate : 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      const payload = { date: form.date, type: form.type, rate, valueVnd: vnd }
      const res = tx ? await updateTransaction(tx.row, payload) : await createTransaction(payload)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success(tx ? "Transaction updated in sheet" : "Transaction added to sheet")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setForm(initial(tx, today()))
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{tx ? `Edit transaction · ${fmtDate(tx.date)}` : "New transaction"}</DialogTitle>
            <DialogDescription>Saved directly to the “Deposit” tab of your Google Sheet.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(type) => setForm({ ...form, type })}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {TX_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rate">Exchange rate (VND / USDT)</Label>
            <Input
              id="rate"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              required
              placeholder="26500"
              value={form.rate}
              onChange={(e) => setForm({ ...form, rate: e.target.value })}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="vnd">Value (VND)</Label>
            <Input
              id="vnd"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              required
              placeholder="1000000"
              value={form.valueVnd}
              onChange={(e) => setForm({ ...form, valueVnd: e.target.value })}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
            <span className="text-muted-foreground">Value (USDT)</span>
            <span className="font-mono font-medium tabular-nums">{fmtUsdt(usdt)}</span>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : tx ? "Save changes" : "Add transaction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function initial(tx: Transaction | undefined, defaultDate: string) {
  return {
    date: tx?.date ?? defaultDate,
    type: String(tx?.type ?? "P2P"),
    rate: tx ? String(tx.rate) : "",
    valueVnd: tx ? String(tx.valueVnd) : "",
  }
}
