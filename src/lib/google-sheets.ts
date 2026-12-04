import "server-only"
import { JWT } from "google-auth-library"
import type { PortfolioInputs, Transaction } from "./portfolio"

// ---------- sheet layout (matches the "Deposit" tab) ----------
// Row 5 = header, data starts at row 6.
// A No | B:C Date | D:E Type | F:G Exchange rate | H:I Value (VND) | J:K Value (USDT, formula =H/F)
// Manual inputs: N9 = Total (Current, USDT), N14 = Current rate
const SHEET = process.env.GOOGLE_SHEET_TAB || "Deposit"
const FIRST_ROW = 6
const MAX_ROW = 2000
const CELL_CURRENT_TOTAL = "N9"
const CELL_CURRENT_RATE = "N14"

const API = "https://sheets.googleapis.com/v4/spreadsheets"

let client: JWT | null = null
function getClient() {
  if (client) return client
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n")
  if (!email || !key) throw new Error("Missing GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY env vars")
  client = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] })
  return client
}

function spreadsheetId() {
  const id = process.env.GOOGLE_SHEET_ID
  if (!id) throw new Error("Missing GOOGLE_SHEET_ID env var")
  return id
}

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await getClient().request<T>({
    url: `${API}/${spreadsheetId()}${path}`,
    method: (init?.method as "GET" | "POST" | "PUT") ?? "GET",
    data: init?.body,
  })
  return res.data
}

const q = (range: string) => encodeURIComponent(`'${SHEET}'!${range}`)

// ---------- parsing ----------

/** Google serial date (days since 1899-12-30) -> yyyy-mm-dd */
function serialToIso(serial: number) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000)
  return d.toISOString().slice(0, 10)
}

/** Accepts a serial number or a "MM/DD/YYYY" / "DD/MM/YYYY" text cell */
function parseDate(v: unknown): string {
  if (typeof v === "number") return serialToIso(v)
  const s = String(v ?? "").trim()
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (!m) return s
  let [a, b] = [Number(m[1]), Number(m[2])]
  // Sheet displays MM/DD; fall back to DD/MM when the first part can't be a month
  if (a > 12) [a, b] = [b, a]
  return `${m[3]}-${String(a).padStart(2, "0")}-${String(b).padStart(2, "0")}`
}

function parseNumber(v: unknown): number {
  if (typeof v === "number") return v
  // text like "27.900,00 đ" (vi-VN)
  const s = String(v ?? "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}

// ---------- read ----------

export async function readPortfolio(): Promise<{ transactions: Transaction[]; inputs: PortfolioInputs }> {
  // Local UI testing without Google credentials: point SHEETS_MOCK_FILE at a JSON
  // file shaped like { transactions: Transaction[], inputs: PortfolioInputs }.
  if (process.env.SHEETS_MOCK_FILE) {
    const { readFile } = await import("node:fs/promises")
    return JSON.parse(await readFile(process.env.SHEETS_MOCK_FILE, "utf8"))
  }
  const ranges = [`A${FIRST_ROW}:K${MAX_ROW}`, CELL_CURRENT_TOTAL, CELL_CURRENT_RATE]
  const params = ranges.map((r) => `ranges=${q(r)}`).join("&")
  const data = await api<{ valueRanges: { values?: unknown[][] }[] }>(
    `/values:batchGet?${params}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`
  )
  const rows = data.valueRanges[0].values ?? []
  const transactions: Transaction[] = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    // stop at the first row without a date (end of the table)
    if (r[1] === undefined || r[1] === "") break
    const rate = parseNumber(r[5])
    const valueVnd = parseNumber(r[7])
    const usdtCell = r[9]
    transactions.push({
      row: FIRST_ROW + i,
      no: parseNumber(r[0]) || i + 1,
      date: parseDate(r[1]),
      type: String(r[3] ?? ""),
      rate,
      valueVnd,
      valueUsdt: typeof usdtCell === "number" ? usdtCell : rate ? valueVnd / rate : 0,
    })
  }
  const cell = (i: number) => parseNumber(data.valueRanges[i].values?.[0]?.[0])
  return { transactions, inputs: { currentTotalUsdt: cell(1), currentRate: cell(2) } }
}

// ---------- write ----------

export type TxInput = { date: string; type: string; rate: number; valueVnd: number }

/** yyyy-mm-dd -> Google serial date. Locale-independent (a =DATE(y,m,d) formula breaks in vi_VN, which uses ";"). */
function isoToSerial(iso: string) {
  const [y, m, d] = iso.split("-").map(Number)
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000
}

function rowValues(row: number, no: number, tx: TxInput) {
  // A..J — merged partner columns (C, E, G, I) get blanks; B's date format comes from row 6
  return [no, isoToSerial(tx.date), "", tx.type, "", tx.rate, "", tx.valueVnd, "", `=H${row}/F${row}`]
}

async function writeRows(rows: { row: number; values: unknown[] }[]) {
  if (!rows.length) return
  await api("/values:batchUpdate", {
    method: "POST",
    body: {
      valueInputOption: "USER_ENTERED",
      data: rows.map((r) => ({ range: `'${SHEET}'!A${r.row}:J${r.row}`, values: [r.values] })),
    },
  })
}

let sheetIdCache: number | null = null
async function getSheetId() {
  if (sheetIdCache !== null) return sheetIdCache
  const meta = await api<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
    "?fields=sheets.properties(sheetId,title)"
  )
  const s = meta.sheets.find((x) => x.properties.title === SHEET)
  if (!s) throw new Error(`Tab "${SHEET}" not found`)
  sheetIdCache = s.properties.sheetId
  return sheetIdCache
}

/** Copy formatting, merges and the Type dropdown from the first data row to `row`. */
async function copyRowFormat(row: number) {
  const sheetId = await getSheetId()
  const src = { sheetId, startRowIndex: FIRST_ROW - 1, endRowIndex: FIRST_ROW, startColumnIndex: 0, endColumnIndex: 11 }
  const dst = { ...src, startRowIndex: row - 1, endRowIndex: row }
  await api(":batchUpdate", {
    method: "POST",
    body: {
      requests: [
        { copyPaste: { source: src, destination: dst, pasteType: "PASTE_FORMAT" } },
        { copyPaste: { source: src, destination: dst, pasteType: "PASTE_DATA_VALIDATION" } },
      ],
    },
  })
}

export async function createTransaction(tx: TxInput) {
  const { transactions } = await readPortfolio()
  const row = FIRST_ROW + transactions.length
  const no = transactions.length + 1
  await copyRowFormat(row)
  await writeRows([{ row, values: rowValues(row, no, tx) }])
}

/** Append several rows at once (e.g. imported P2P orders), in the order given. */
export async function createTransactions(txs: TxInput[]) {
  if (!txs.length) return
  const { transactions } = await readPortfolio()
  const rows = txs.map((tx, i) => {
    const row = FIRST_ROW + transactions.length + i
    return { row, values: rowValues(row, transactions.length + i + 1, tx) }
  })
  for (const r of rows) await copyRowFormat(r.row)
  await writeRows(rows)
}

export async function updateTransaction(row: number, tx: TxInput) {
  const { transactions } = await readPortfolio()
  const idx = transactions.findIndex((t) => t.row === row)
  if (idx < 0) throw new Error("Transaction not found — sync and try again")
  await writeRows([{ row, values: rowValues(row, idx + 1, tx) }])
}

/** Shift the rows below up by one (only columns A:K, so the summary block in M:R stays put). */
export async function deleteTransaction(row: number) {
  const { transactions } = await readPortfolio()
  const idx = transactions.findIndex((t) => t.row === row)
  if (idx < 0) throw new Error("Transaction not found — sync and try again")
  const below = transactions.slice(idx + 1)
  await writeRows(
    below.map((t, k) => {
      const target = row + k
      return { row: target, values: rowValues(target, idx + 1 + k, t) }
    })
  )
  const last = FIRST_ROW + transactions.length - 1
  await api(`/values/${q(`A${last}:K${last}`)}:clear`, { method: "POST", body: {} })
}

/** Write only the current USDT/VND rate (N14). */
export async function updateCurrentRate(rate: number) {
  await api(`/values/${q(CELL_CURRENT_RATE)}?valueInputOption=RAW`, {
    method: "PUT",
    body: { values: [[rate]] },
  })
}

/** Write only Total (Current) — used when the value comes from OKX. */
export async function updateCurrentTotal(totalUsdt: number) {
  await api(`/values/${q(CELL_CURRENT_TOTAL)}?valueInputOption=RAW`, {
    method: "PUT",
    body: { values: [[Math.round(totalUsdt * 100) / 100]] },
  })
}

// ---------- "Daily" tab: one snapshot row per day ----------
// A Date | B Holding (USDT, OKX) | C Rate (VND/USDT, P2P) | D Value (VND) | E Invested (VND)
// F Invested (USDT) | G PNL (USDT) | H ROI (%)

const DAILY = process.env.GOOGLE_SHEET_DAILY_TAB || "Daily"
const qd = (range: string) => encodeURIComponent(`'${DAILY}'!${range}`)
const DAILY_HEADER = [
  "Date",
  "Holding (USDT)",
  "Rate (VND/USDT)",
  "Value (VND)",
  "Invested (VND)",
  "Invested (USDT)",
  "PNL (USDT)",
  "ROI (%)",
]

export type DailySnapshot = {
  /** yyyy-mm-dd (Vietnam time) */
  date: string
  holdingUsdt: number
  rate: number
  valueVnd: number
  investedVnd: number
  investedUsdt: number
  pnlUsdt: number
  /** fraction, 0.1987 = 19.87% */
  roi: number
}

/** Create the Daily tab (header, formats, frozen header row) if it doesn't exist yet. */
async function ensureDailyTab() {
  const meta = await api<{ sheets: { properties: { title: string } }[] }>("?fields=sheets.properties.title")
  if (meta.sheets.some((x) => x.properties.title === DAILY)) return
  const res = await api<{ replies: { addSheet: { properties: { sheetId: number } } }[] }>(":batchUpdate", {
    method: "POST",
    body: { requests: [{ addSheet: { properties: { title: DAILY, gridProperties: { frozenRowCount: 1 } } } }] },
  })
  const sheetId = res.replies[0].addSheet.properties.sheetId
  const col = (c: number) => ({ sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 })
  const fmt = (c: number, type: string, pattern: string) => ({
    repeatCell: {
      range: col(c),
      cell: { userEnteredFormat: { numberFormat: { type, pattern } } },
      fields: "userEnteredFormat.numberFormat",
    },
  })
  await api(":batchUpdate", {
    method: "POST",
    body: {
      requests: [
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: { userEnteredFormat: { textFormat: { bold: true } } },
            fields: "userEnteredFormat.textFormat.bold",
          },
        },
        fmt(0, "DATE", "mm/dd/yyyy"),
        fmt(1, "NUMBER", "#,##0.00"),
        fmt(2, "NUMBER", "#,##0"),
        fmt(3, "NUMBER", "#,##0"),
        fmt(4, "NUMBER", "#,##0"),
        fmt(5, "NUMBER", "#,##0.00"),
        fmt(6, "NUMBER", "#,##0.00"),
        fmt(7, "PERCENT", "0.00%"),
      ],
    },
  })
  await api(`/values/${qd("A1:H1")}?valueInputOption=RAW`, { method: "PUT", body: { values: [DAILY_HEADER] } })
}

/** All daily snapshots, oldest first. Empty if the Daily tab doesn't exist yet. */
export async function readDaily(): Promise<DailySnapshot[]> {
  let rows: unknown[][]
  try {
    const data = await api<{ values?: unknown[][] }>(
      `/values/${qd("A2:H")}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`
    )
    rows = data.values ?? []
  } catch (e) {
    // tab not created yet → "Unable to parse range"
    if (e instanceof Error && /parse range|400/i.test(e.message)) return []
    throw e
  }
  return rows
    .filter((r) => r[0] !== undefined && r[0] !== "")
    .map((r) => ({
      date: parseDate(r[0]),
      holdingUsdt: parseNumber(r[1]),
      rate: parseNumber(r[2]),
      valueVnd: parseNumber(r[3]),
      investedVnd: parseNumber(r[4]),
      investedUsdt: parseNumber(r[5]),
      pnlUsdt: parseNumber(r[6]),
      roi: parseNumber(r[7]),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Write today's snapshot: replaces the row for that date if it exists, otherwise appends. */
export async function upsertDaily(s: DailySnapshot) {
  await ensureDailyTab()
  const values = [
    [
      isoToSerial(s.date),
      round(s.holdingUsdt, 2),
      round(s.rate, 0),
      round(s.valueVnd, 0),
      round(s.investedVnd, 0),
      round(s.investedUsdt, 2),
      round(s.pnlUsdt, 2),
      round(s.roi, 6),
    ],
  ]
  const dates = await api<{ values?: unknown[][] }>(
    `/values/${qd("A2:A")}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`
  )
  const existing = dates.values ?? []
  const idx = existing.findIndex((r) => parseDate(r[0]) === s.date)
  // same day → overwrite that row; new day → next empty row. Writing in place (not "insert rows")
  // keeps the column number formats set up in ensureDailyTab.
  const row = (idx >= 0 ? idx : existing.length) + 2
  await api(`/values/${qd(`A${row}:H${row}`)}?valueInputOption=RAW`, { method: "PUT", body: { values } })
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d

export function sheetUrl() {
  return `https://docs.google.com/spreadsheets/d/${process.env.GOOGLE_SHEET_ID ?? ""}/edit`
}
