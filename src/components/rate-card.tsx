"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PencilIcon, SparklesIcon } from "lucide-react"
import { toast } from "sonner"
import { fetchMarketRate, updateCurrentRate } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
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
import { fmtVnd, type PortfolioInputs, type RateSource, type Summary } from "@/lib/portfolio"
import { Private } from "@/components/private-value"
import { LiveStatus } from "@/components/live-status"
import { cn } from "@/lib/utils"

function Row({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="flex flex-1 items-center justify-between border-b px-4 py-2.5 text-sm last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-medium tabular-nums",
          tone === "up" && "text-emerald-500",
          tone === "down" && "text-red-500"
        )}
      >
        {value}
      </span>
    </div>
  )
}

const tone = (n: number) => (n >= 0 ? "up" : "down")

/** USDT/VND rate table: AVG buy rate vs today's OKX P2P rate (manual edit only when the live rate is down). */
export function RateCard({ summary: s, inputs, rate }: { summary: Summary; inputs: PortfolioInputs; rate: RateSource }) {
  const live = rate.source === "okx-p2p"
  return (
    <Card className="gap-0 py-0">
      <div className="flex h-10 items-center justify-between bg-header px-4 text-sm font-semibold text-header-foreground">
        Rate
        {live ? (
          <LiveStatus source="OKX P2P" live />
        ) : (
          // live rate unavailable → show it, and keep manual editing of sheet N14
          <span className="flex items-center gap-1">
            <LiveStatus
              source="OKX P2P"
              live={false}
              title={"error" in rate && rate.error ? `${rate.error} — using the sheet value` : undefined}
            />
            <RateDialog currentRate={inputs.currentRate} />
          </span>
        )}
      </div>
      <Row label="AVG Rate" value={fmtVnd(s.avgRate)} />
      <Row label="Current" value={fmtVnd(s.currentRate)} />
      <Row label="Rate ROI" value={fmtVnd(s.rateRoi)} tone={tone(s.rateRoi)} />
      <Row label="Unrealized PNL" value={<Private>{fmtVnd(s.unrealizedPnlVnd)}</Private>} tone={tone(s.unrealizedPnlVnd)} />
    </Card>
  )
}

/** Edit the current USDT/VND rate (sheet cell N14). Total (Current) comes from OKX, so it isn't editable. */
function RateDialog({ currentRate }: { currentRate: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [fetching, startFetch] = useTransition()
  const [rate, setRate] = useState(String(currentRate))

  const useMarket = () =>
    startFetch(async () => {
      const r = await fetchMarketRate()
      if (r) setRate(String(r))
      else toast.error("Could not fetch market rate")
    })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      const res = await updateCurrentRate(Number(rate))
      if (!res.ok) return void toast.error(res.error)
      toast.success("Current rate saved to sheet")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setRate(String(currentRate))
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground">
          <PencilIcon /> Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Current rate</DialogTitle>
            <DialogDescription>The USDT → VND rate used for Unrealized PNL. Saved to cell N14.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="crate">Current rate (VND / USDT)</Label>
            <div className="flex gap-2">
              <Input id="crate" type="number" step="any" min="0" required value={rate} onChange={(e) => setRate(e.target.value)} />
              <Button type="button" variant="outline" onClick={useMarket} disabled={fetching}>
                <SparklesIcon /> {fetching ? "…" : "Market"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">“Market” pulls the USDT/VND price from CoinGecko (P2P rate may differ).</p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
