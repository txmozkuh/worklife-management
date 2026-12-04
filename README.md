# Crypto Portfolio

Personal USDT portfolio dashboard that reads and writes your Google Sheet ("Deposit" tab).

- Next.js 16 (App Router, server actions) · shadcn/ui (dark mode) · Recharts
- **App → Sheet:** add / edit / delete transactions and edit *Total (Current)* + *Current rate*; the sheet updates immediately.
- **Sheet → App:** edit the sheet by hand, then press **Sync sheet** (every page load also reads fresh data).
- Same formulas as the sheet: Value USDT = VND / rate, AVG rate, ROI %, ROI USDT, Rate ROI, Unrealized PNL.
- Password-protected (single user).
- Sidebar: **Cryptocurrency → Overview** (KPIs, charts, totals/ROI) and **Dashboard** (records table with add / edit / delete).

## How it maps to the sheet

| Sheet | App |
|---|---|
| Rows 6+ · A No, B Date, D Type, F Exchange rate, H Value (VND), J Value (USDT) `=H/F` | Inflow table + form |
| M6 / O6 / Q6 – Total VND, Total USDT, AVG rate | Totals panel (computed in app) |
| **N9** Total (Current) – typed by hand | Calculate → Edit |
| **N14** Current rate – typed by hand | Calculate → Edit (with a "Market" button for CoinGecko's USDT/VND price) |
| N10, N11, N15, N16 – ROI %, ROI USDT, Rate ROI, Unrealized PNL | Computed in app |

The app writes the Value (USDT) formula into each new row and copies formatting and the Type dropdown from row 6. Deleting a row only shifts columns A–K up, so the summary block in M–R stays in place.

## Setup (one time, ~10 min)

### 1. Create a Google service account
1. Go to <https://console.cloud.google.com/> → create (or pick) a project.
2. **APIs & Services → Library** → enable **Google Sheets API**.
3. **IAM & Admin → Service Accounts → Create service account** (any name, no roles needed).
4. Open it → **Keys → Add key → Create new key → JSON**. A `.json` file downloads. Keep it secret.

### 2. Share the sheet with it
Open your sheet → **Share** → paste the service account's `client_email` (from the JSON) → **Editor** → Send.

### 3. Run locally
```bash
cp .env.example .env.local
# fill GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY from the JSON, set APP_PASSWORD
pnpm install
pnpm dev
```
Open http://localhost:3000.

### 4. Deploy free on Vercel
1. Push this folder to a GitHub repo.
2. <https://vercel.com/new> → import the repo.
3. Add the environment variables from `.env.example` (paste `GOOGLE_PRIVATE_KEY` exactly as in the JSON, including `\n`).
4. Deploy.

## OKX (optional): live "Total (Current)"

1. On OKX: **Profile → API → Create API key** with **Read** permission only (no Trade / Withdraw).
2. Put `OKX_API_KEY`, `OKX_API_SECRET`, `OKX_API_PASSPHRASE` in `.env` (and in Vercel env vars).
3. The Overview then shows your OKX balance (all accounts, valued in USDT) as **Current holding**. ROI and PNL use it.
4. **Sync sheet** also writes that balance into cell N9, and a daily Vercel cron (`vercel.json`, 01:00 UTC = 08:00 Vietnam) does the same. Set `CRON_SECRET` in Vercel for the cron to run.

If OKX is unreachable, the app falls back to the value in N9 and shows a red badge.

### Daily history ("Daily" tab)
Every **Sync** and the daily cron write one row per day (Vietnam date) to a `Daily` tab, created automatically:
Date · Holding (USDT) · Rate · Value (VND) · Invested (VND/USDT) · PNL (USDT) · ROI. Re-syncing the same day updates that row.
The Overview's Capital growth chart draws these as the "OKX holding" line next to USDT bought, and the Current holding card shows the change since the previous snapshot.

## Notes
- Dates are written as real dates (`=DATE(y,m,d)`). Some existing rows hold dates typed as text (for example `14/11/2026`); the app reads both formats, and they're stored as real dates once you edit them in the app.
- The sheet's own totals `M6 = SUM(H6:I39)` and `O6 = SUM(J6:K46)` stop at rows 39 and 46. The app's totals have no limit; extend those ranges in the sheet if you go past ~34 transactions.

## Docker

Runs the production build (much faster than `pnpm dev`). Secrets come from `.env` at run time and are never copied into the image.

```bash
pnpm docker                    # build + start on :5000, or the next free port if taken
docker compose port app 3000   # which port it got
docker compose logs -f         # logs
docker compose down            # stop
```

Use `docker compose` rather than `docker run --env-file`: plain `docker run` keeps the quotes around `GOOGLE_PRIVATE_KEY` and the key breaks.
The daily snapshot cron only runs on Vercel — with Docker, press **Sync** (or call `/api/cron/okx` with `Authorization: Bearer $CRON_SECRET` from your own scheduler).
