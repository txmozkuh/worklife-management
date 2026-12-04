import { cn } from "@/lib/utils"

/** "OKX · ● live" (green, pulsing) or "OKX · ● disconnected" (red). */
export function LiveStatus({
  source,
  live,
  title,
  className,
}: {
  source: string
  live: boolean
  /** tooltip, e.g. the error message */
  title?: string
  className?: string
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-normal", className)} title={title}>
      <span className="opacity-70">{source}</span>
      <span className="relative flex size-2">
        {live && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />}
        <span className={cn("relative inline-flex size-2 rounded-full", live ? "bg-emerald-500" : "bg-red-500")} />
      </span>
      <span className={cn("font-medium", live ? "text-emerald-500" : "text-red-500")}>
        {live ? "live" : "disconnected"}
      </span>
    </span>
  )
}
