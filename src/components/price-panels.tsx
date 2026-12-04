"use client"

import { useEffect, useState } from "react"
import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react"
import { Line, LineChart, YAxis } from "recharts"
import { fetchTickers } from "@/app/actions"
import { Card } from "@/components/ui/card"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import type { Ticker } from "@/lib/okx"
import { cn } from "@/lib/utils"

const REFRESH_MS = 15_000

const usd = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" })

/** BTC and ETH live price cards (OKX public data), refreshed every 15s while the page is visible. */
export function PricePanels({ initial }: { initial: Ticker[] | null }) {
  const [tickers, setTickers] = useState(initial)

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") fetchTickers().then((t) => t && setTickers(t))
    }
    const id = setInterval(tick, REFRESH_MS)
    return () => clearInterval(id)
  }, [])

  return (
    // stacked on lg (sharing the cell's height), side by side on md
    <div className="grid h-full gap-4 md:grid-cols-2 lg:flex lg:flex-col">
      {tickers ? (
        tickers.map((t) => <PriceCard key={t.instId} t={t} />)
      ) : (
        <Card className="gap-0 py-0 md:col-span-2 lg:flex-1">
          <p className="p-4 text-sm text-muted-foreground">Live BTC / ETH prices are unavailable right now.</p>
        </Card>
      )}
    </div>
  )
}

function PriceCard({ t }: { t: Ticker }) {
  const up = t.change24h >= 0
  const [base, quote] = t.instId.split("-")
  const config = { close: { label: base, color: up ? "var(--color-emerald-500)" : "var(--color-red-500)" } } satisfies ChartConfig
  return (
    <Card className="gap-0 py-0 lg:min-h-0 lg:flex-1">
      <div className="flex flex-1 items-center gap-3 px-4 py-3">
        <CoinLogo symbol={base} />
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold">{base}</span>
            <span className="text-xs text-muted-foreground">
              {COINS[base]?.name ?? base} · {quote}
            </span>
          </div>
          <div className="text-lg font-medium tabular-nums">{usd.format(t.last)}</div>
          <div
            className={cn(
              "flex items-center gap-0.5 text-xs font-medium tabular-nums",
              up ? "text-emerald-500" : "text-red-500"
            )}
          >
            {up ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownRightIcon className="size-3.5" />}
            {pct.format(t.change24h * 100)}% · 24h
          </div>
        </div>
        {t.spark.length > 1 && (
          <ChartContainer config={config} className="ml-auto aspect-auto h-12 w-24 shrink-0" aria-label={`${base} last 24h`}>
            <LineChart data={t.spark.map((close) => ({ close }))} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
              <YAxis hide domain={["dataMin", "dataMax"]} />
              <Line dataKey="close" type="monotone" stroke="var(--color-close)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        )}
      </div>
    </Card>
  )
}

const COINS: Record<string, { name: string; color: string; path: string }> = {
  // Simplified brand marks, drawn on a 32×32 grid
  BTC: {
    name: "Bitcoin",
    color: "#F7931A",
    path: "M21.6 14.2c.3-2-1.2-3-3.3-3.7l.7-2.7-1.6-.4-.7 2.6-1.3-.3.7-2.7-1.6-.4-.7 2.7-1-.2-2.2-.6-.4 1.7s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.1.2.1-.2-.1-1.1 4.4c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.1.5 1.1.3-.7 2.8 1.6.4.7-2.7 1.3.3-.7 2.7 1.6.4.7-2.8c2.8.5 4.9.3 5.8-2.2.7-2-.1-3.2-1.5-3.9 1-.2 1.8-.9 2-2.3zm-3.7 5.2c-.5 2-3.9.9-5 .6l.9-3.5c1.1.3 4.6.8 4.1 2.9zm.5-5.2c-.5 1.8-3.3.9-4.2.7l.8-3.2c.9.2 3.9.6 3.4 2.5z",
  },
  ETH: {
    name: "Ethereum",
    color: "#627EEA",
    path: "M16 4l-.2.6v14.8l.2.2 6.8-4zm0 0L9.2 15.6l6.8 4V4zm0 16.9l-.1.1v5.2l.1.3 6.8-9.6zm0 5.6v-5.6l-6.8-4zm0-6.9l6.8-4-6.8-3.1zm-6.8-4l6.8 4v-7.1z",
  },
}

function CoinLogo({ symbol }: { symbol: string }) {
  const coin = COINS[symbol]
  if (!coin) {
    return (
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
        {symbol.slice(0, 3)}
      </div>
    )
  }
  return (
    <svg viewBox="0 0 32 32" className="size-9 shrink-0" role="img" aria-label={coin.name}>
      <circle cx="16" cy="16" r="16" fill={coin.color} />
      <path d={coin.path} fill="#fff" fillRule="evenodd" />
    </svg>
  )
}
