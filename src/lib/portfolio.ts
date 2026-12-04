// Pure portfolio logic shared by server and client. Mirrors the formulas in the
// "Deposit" sheet so the app and the sheet always agree:
//   J  Value (USDT)    = H / F
//   M6 Total (VND)     = SUM(H)
//   O6 Total (USDT)    = SUM(J)
//   Q6 AVG Rate        = M6 / O6
//   N10 ROI (%)        = (N9 - O6) / O6
//   N11 ROI (USDT)     = N9 - O6
//   N15 Rate ROI       = N14 - Q6
//   N16 Unrealized PNL = N14 * N11

export const TX_TYPES = ["P2P", "Dep"] as const
export type TxType = (typeof TX_TYPES)[number] | (string & {})

export type Transaction = {
  /** 1-based sheet row number, used as the id for update/delete */
  row: number
  no: number
  /** ISO date yyyy-mm-dd */
  date: string
  type: TxType
  /** VND per 1 USDT */
  rate: number
  valueVnd: number
  valueUsdt: number
}

export type PortfolioInputs = {
  /** N9 – current total holding in USDT (entered manually) */
  currentTotalUsdt: number
  /** N14 – current USDT/VND rate (entered manually) */
  currentRate: number
}

/** Where the current USDT→VND rate came from */
export type RateSource = { source: "okx-p2p"; at: string } | { source: "sheet"; error?: string }

/** Where "Total (Current)" came from */
export type HoldingSource =
  | { source: "okx"; at: string; details: { trading: number; funding: number; earn: number; classic: number } }
  | { source: "sheet"; error?: string }

export type Summary = {
  totalVnd: number
  totalUsdt: number
  avgRate: number
  currentTotalUsdt: number
  roiPct: number
  roiUsdt: number
  currentRate: number
  rateRoi: number
  unrealizedPnlVnd: number
  currentValueVnd: number
}

export function computeSummary(txs: Transaction[], inputs: PortfolioInputs): Summary {
  const totalVnd = sum(txs.map((t) => t.valueVnd))
  const totalUsdt = sum(txs.map((t) => t.valueUsdt))
  const avgRate = totalUsdt ? totalVnd / totalUsdt : 0
  const { currentTotalUsdt, currentRate } = inputs
  const roiUsdt = currentTotalUsdt - totalUsdt
  return {
    totalVnd,
    totalUsdt,
    avgRate,
    currentTotalUsdt,
    roiPct: totalUsdt ? roiUsdt / totalUsdt : 0,
    roiUsdt,
    currentRate,
    rateRoi: currentRate - avgRate,
    unrealizedPnlVnd: currentRate * roiUsdt,
    currentValueVnd: currentRate * currentTotalUsdt,
  }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)

// ---------- formatting (vi-VN, same look as the sheet) ----------

const vnd = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num2 = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 })

export const fmtVnd = (n: number) => `${vnd.format(n)} đ`
export const fmtUsdt = (n: number) => num2.format(n)
export const fmtPct = (n: number) => `${num2.format(n * 100)}%`
export const fmtCompact = (n: number) => compact.format(n)

/** ISO yyyy-mm-dd -> MM/DD/YYYY (the sheet's display format) */
export function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-")
  return y && m && d ? `${m}/${d}/${y}` : iso
}

// ---------- time range filter ----------

export type RangePreset = "all" | "30d" | "3m" | "6m" | "12m" | "ytd" | "custom"
/** Inclusive ISO dates; undefined = open-ended */
export type DateRange = { from?: string; to?: string }

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "30d", label: "Last 30 days" },
  { value: "3m", label: "Last 3 months" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "ytd", label: "This year" },
  { value: "custom", label: "Custom range" },
]

export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** Resolve a preset to a concrete range, relative to `today`. */
export function presetRange(preset: Exclude<RangePreset, "custom">, today: Date): DateRange {
  const d = new Date(today)
  switch (preset) {
    case "all":
      return {}
    case "30d":
      d.setDate(d.getDate() - 29)
      return { from: toIso(d) }
    case "3m":
    case "6m":
    case "12m":
      d.setMonth(d.getMonth() - Number.parseInt(preset))
      d.setDate(d.getDate() + 1)
      return { from: toIso(d) }
    case "ytd":
      return { from: `${d.getFullYear()}-01-01` }
  }
}

export const inRange = (iso: string, r: DateRange) => (!r.from || iso >= r.from) && (!r.to || iso <= r.to)
