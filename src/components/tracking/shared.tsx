import { LiveStatus } from "@/components/live-status"
import { Private } from "@/components/private-value"
import { cn } from "@/lib/utils"

/** Price with more decimals for cheaper coins. */
export const fmtPx = (n: number) =>
  new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: n >= 10000 ? 1 : n >= 100 ? 2 : n >= 1 ? 4 : 8,
  }).format(n)

/** Coin amount: up to 8 decimals, fewer for big amounts. */
export const fmtAmt = (n: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: Math.abs(n) >= 1000 ? 2 : Math.abs(n) >= 1 ? 4 : 8 }).format(n)

const pctFmt = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" })
export const fmtSignedPct = (ratio: number) => `${pctFmt.format(ratio * 100)}%`

const usdFmt = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" })
export const fmtSigned = (n: number) => usdFmt.format(n)

const dt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})
export const fmtDateTime = (iso: string) => dt.format(new Date(iso))

export const tone = (n: number | null | undefined) =>
  n == null || n === 0 ? "text-muted-foreground" : n > 0 ? "text-emerald-500" : "text-red-500"

/** Coloured +/- value that the eye button can hide. */
export function Pnl({ value, ratio, hideValue = true }: { value: number | null; ratio?: number | null; hideValue?: boolean }) {
  if (value == null) return <span className="text-muted-foreground">—</span>
  const v = fmtSigned(value)
  return (
    <span className={cn("flex flex-col items-end leading-tight tabular-nums", tone(value))}>
      <span className="font-medium">{hideValue ? <Private>{v}</Private> : v}</span>
      {ratio != null && <span className="text-xs opacity-80">{fmtSignedPct(ratio)}</span>}
    </span>
  )
}

/** Round coin badge with the first letters of the ticker, coloured from its name. */
export function CoinAvatar({ ccy, className }: { ccy: string; className?: string }) {
  let h = 0
  for (const c of ccy) h = (h * 31 + c.charCodeAt(0)) % 360
  return (
    <span
      aria-hidden
      className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white", className)}
      style={{ background: `oklch(0.6 0.15 ${h})` }}
    >
      {ccy.slice(0, 4)}
    </span>
  )
}

export function SideBadge({ side }: { side: "buy" | "sell" }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-xs font-medium",
        side === "buy" ? "bg-emerald-500/15 text-emerald-500" : "bg-red-500/15 text-red-500"
      )}
    >
      {side === "buy" ? "Buy" : "Sell"}
    </span>
  )
}

/** Card title bar used by every Tracking table. */
export function SectionHeader({
  title,
  description,
  error,
  children,
}: {
  title: string
  description?: React.ReactNode
  /** set when this part couldn't be loaded */
  error?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-semibold">
          {title}
          <LiveStatus source="OKX" live={!error} title={error} />
        </h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  )
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="h-24 text-center text-sm text-muted-foreground">
        {children}
      </td>
    </tr>
  )
}

export const headRow = "bg-header hover:bg-header [&>th]:font-semibold [&>th]:text-header-foreground"
