import { Private } from "@/components/private-value"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { fmtUsdt, fmtVnd, type Summary } from "@/lib/portfolio"

/** All-time total deposited (from the Deposit tab). */
export function InvestedCard({ summary: s, count }: { summary: Summary; count: number }) {
  return (
    <Card size="sm" className="justify-between">
      <CardHeader>
        <CardDescription>Total invested</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-end gap-1 text-right">
        <CardTitle className="text-lg font-medium tabular-nums group-data-[size=sm]/card:text-lg"><Private>{fmtVnd(s.totalVnd)}</Private></CardTitle>
        <p className="text-xs text-muted-foreground tabular-nums">
          <Private>{fmtUsdt(s.totalUsdt)}</Private> USDT bought · {count} buys
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">AVG rate {fmtVnd(s.avgRate)}</p>
      </CardContent>
    </Card>
  )
}
