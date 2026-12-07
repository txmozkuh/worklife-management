# Crypto Portfolio

A personal dashboard for a USDT portfolio. Your buys live in a **Google Sheet**, your live balance, positions and trades come from **OKX** (read-only), and the app puts it all on one screen.

Built with Next.js 16 (App Router, server actions), shadcn/ui (Radix), Recharts and pnpm. Runs locally, in Docker or on Vercel.

- [Features](#features)
- [Setup](#setup)
- [Run it](#run-it)
- [How to use](#how-to-use)
- [How it maps to the sheet](#how-it-maps-to-the-sheet)
- [Environment variables](#environment-variables)
- [Troubleshooting](#troubleshooting)

## Features

**Overview**

- **Current holding**: your whole OKX balance in USDT and VND, plus the change since yesterday's snapshot.
- **ROI**: today's value compared with everything you bought, in % and USDT/VND.
- **Current positions**: open OKX positions with entry → mark price, PNL and leverage. Two are visible; scroll for more.
- **Capital growth**: USDT bought over time compared with your real OKX holding (one point per day).
- **Daily ROI**: a GitHub-style calendar of closed positions, three months at a time. Green days were profitable and red days lost money; hover a square for that day's ROI and PNL.
- **Exchange rate** (each buy compared with your running AVG rate), **Monthly inflow**, and live **BTC / ETH** prices.
- A **time filter** (All time, 30 days, 3/6/12 months, this year or a custom range) and **auto-refresh** every 30 seconds while the tab is open.

**Dashboard**

- **Total invested** and the **Rate** card: AVG rate, current OKX P2P rate, Rate ROI and unrealized PNL.
- The **Inflow** table: add, edit and delete transactions. Changes are written straight to the sheet.
- **Sync sheet**: reloads the sheet and saves today's OKX balance, P2P rate and daily snapshot.
- **Sync P2P**: finds completed OKX P2P buys from the last day, week or month that aren't in the sheet yet, and adds them.

**Tracking**

- **Current spot positions**: every coin in your OKX trading account with amount, average cost, live price and 24h change, value and share of the total, unrealized and total PNL.
- **Spot orders**: open orders, and filled or canceled orders from the last 3 months, filterable by status and side.
- **Spot position history**: positions you bought and then sold off in the last 3 months, rebuilt from your fills, with realized PNL (average-cost method, fees included) and win rate.

**Everywhere**

- An **eye button** in the top bar hides every account amount as `******`, which is handy when sharing your screen.
- A single password protects the app. Light and dark themes are both available.

## Setup

You need **Node 20.9+** with **pnpm** (`corepack enable` turns it on), a Google account and, optionally, an OKX account. Allow about 15 minutes.

### 1. The Google Sheet

The app works with a sheet laid out like this, in a tab named `Deposit` (you can change the name with `GOOGLE_SHEET_TAB`):

| Where | What |
|---|---|
| Row 6 and below | One buy per row: **A** No · **B** Date · **D** Type (e.g. P2P) · **F** Exchange rate · **H** Value (VND) · **J** Value (USDT) `=H/F` |
| **N9** | Total (Current) in USDT. Filled in from OKX when it's connected. |
| **N14** | Current USDT/VND rate. Filled in from OKX P2P when it's available. |

A `Daily` tab is created automatically the first time you sync.

### 2. A Google service account (so the app can read and write the sheet)

1. Open <https://console.cloud.google.com/> and create or pick a project.
2. Go to **APIs & Services → Library** and enable the **Google Sheets API**.
3. Go to **IAM & Admin → Service Accounts → Create service account**. Any name works, and it needs no roles.
4. Open the service account, then **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
5. Open your sheet → **Share** → paste the `client_email` from that JSON → **Editor**.

> The JSON file is a password. Don't commit it or paste it anywhere. Copy the two values you need into `.env` (step 4), then delete the file.

### 3. An OKX API key (optional, read-only)

On OKX, go to **Profile → API → Create API key** and choose **Read** permission only: **no Trade, no Withdraw**.

With a key set up, the app shows your live balance, open positions, closed positions (for Daily ROI) and P2P buys. Without one, it uses the values in N9 and N14.

### 4. The `.env` file

```bash
cp .env.example .env
```

Fill it in (see [Environment variables](#environment-variables)):

```bash
GOOGLE_SHEET_ID=...                    # the long part of the sheet URL: /spreadsheets/d/<ID>/edit
GOOGLE_SERVICE_ACCOUNT_EMAIL=...       # client_email from the JSON
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"   # private_key, with the \n kept
APP_PASSWORD=...                       # the password to open the app
OKX_API_KEY=...                        # optional
OKX_API_SECRET=...
OKX_API_PASSPHRASE=...
```

`.env` is git-ignored, so it never leaves your machine.

## Run it

### Development

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.

### Docker (recommended for everyday use)

The Docker image runs the production build, which is much faster than `pnpm dev`. Secrets are read from `.env` when the container starts and are never baked into the image.

```bash
pnpm docker                    # build + start on port 5000, or the next free port
docker compose port app 3000   # which port it got
docker compose logs -f         # logs
docker compose down            # stop
```

The start script prints the address, e.g. `▶ Running at http://localhost:5001`. On a Mac, port 5000 is often taken by AirPlay Receiver, so 5001 is normal.

After pulling new code, run `pnpm docker` again to rebuild.

### Vercel (free hosting)

1. Go to <https://vercel.com/new> and import this GitHub repo.
2. Add every variable from your `.env` under **Settings → Environment Variables**. Paste `GOOGLE_PRIVATE_KEY` exactly as it appears in the JSON, `\n` included.
3. Add `CRON_SECRET` (any long random string) to turn on the daily snapshot. It runs at 01:00 UTC (08:00 Vietnam), as set in `vercel.json`.
4. Deploy.

`vercel.json` pins the framework to Next.js and runs the server in Singapore (`sin1`): it's close to Vietnam, and OKX refuses connections from US servers (Vercel's default). `.vercelignore` keeps `.env` and key files out of uploads made with the `vercel` command.

## How to use

### Every day

- Open **Overview**. Everything is live and refreshes every 30 seconds. The "Updated hh:mm:ss" stamp next to the time filter shows when.
- A green **● live** dot means the card is reading from OKX right now. A red **● disconnected** dot means OKX didn't answer, so the card shows the sheet's value instead. Hover the dot to see the error.
- Click the **eye** icon (top right) to hide or show amounts.

### After you buy USDT on OKX P2P

1. Go to **Dashboard → Sync P2P**.
2. Pick **Day**, **Week** or **Month**. Orders already in the sheet show **✓ In sheet**.
3. For each new order, type the **VND you paid**. OKX's API doesn't report it, so it can't be filled in for you; the rate preview updates as you type.
4. Click **Add N to sheet**. The rows are added, and Sync sheet runs by itself afterwards.

Nothing already in the sheet is ever changed or removed.

### Adding or fixing a transaction by hand

On **Dashboard**, use **Add transaction**, or the ✏️ / 🗑 buttons on a row. The sheet updates immediately: the app writes the `=H/F` formula and copies formatting and the Type dropdown from row 6.

If you edit the sheet directly, press **Sync sheet** (or just reload) to see the changes.

### The Daily tab

Every **Sync sheet** and every Vercel cron run writes one row per day (Vietnam date): Holding, Rate, Value (VND), Invested, PNL and ROI. Syncing again on the same day updates that day's row. These rows draw the green "OKX holding" line in Capital growth.

## How it maps to the sheet

| Sheet | App |
|---|---|
| Rows 6+, A–J | Inflow table, add / edit / delete |
| M6 / O6 / Q6: total VND, total USDT, AVG rate | Computed in the app (no row limit) |
| **N9** Total (Current) | Live OKX balance. Written on every Sync. |
| **N14** Current rate | Live OKX P2P rate. Written on every Sync. Editable on the Rate card when OKX P2P is down (with a CoinGecko "Market" button). |
| N10, N11, N15, N16: ROI %, ROI USDT, Rate ROI, Unrealized PNL | Computed in the app with the same formulas |
| `Daily` tab | Capital growth history, "change since" on Current holding |

Deleting a transaction only shifts columns A–K up, so the summary block in M–R stays in place.

The sheet's own totals (`M6 = SUM(H6:I39)`, `O6 = SUM(J6:K46)`) stop at rows 39 and 46. The app's totals have no limit, but extend those ranges in the sheet once you pass about 34 buys.

## Environment variables

| Name | Required | What it's for |
|---|---|---|
| `GOOGLE_SHEET_ID` | ✅ | The sheet's ID, from its URL |
| `GOOGLE_SHEET_TAB` | | Tab with the buys (default `Deposit`) |
| `GOOGLE_SHEET_DAILY_TAB` | | Tab for daily snapshots (default `Daily`) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | ✅ | `client_email` from the service-account JSON |
| `GOOGLE_PRIVATE_KEY` | ✅ | `private_key` from the JSON, in quotes, with `\n` |
| `APP_PASSWORD` | ✅ | Login password. Leave it empty only for local testing. |
| `OKX_API_KEY` / `OKX_API_SECRET` / `OKX_API_PASSPHRASE` | | OKX **read-only** key: live balance, positions, Daily ROI, Sync P2P |
| `OKX_BASE_URL` | | Use another OKX domain (default `https://www.okx.com`) |
| `CRON_SECRET` | | Turns on the daily Vercel cron (`/api/cron/okx`) |
| `SHEETS_MOCK_FILE` | | Read demo data from a JSON file instead of the real sheet (UI testing) |
| `OKX_MOCK_FILE` | | Demo spot data for the Tracking page: `{ balance, pending, orders, fills }` as raw OKX rows (UI testing) |

## Troubleshooting

| Problem | Fix |
|---|---|
| A card says **disconnected** | OKX didn't answer or the key is wrong. Hover the dot for the error. It usually clears on the next refresh. |
| "Failed to find Server Action" or a button does nothing after a rebuild | The open tab is from the old build. Reload the page. |
| Google errors such as `invalid_grant` or `DECODER routines` | `GOOGLE_PRIVATE_KEY` is malformed. Keep the quotes and the `\n`, and use `docker compose`, not `docker run --env-file` (which keeps the quotes and breaks the key). |
| "The caller does not have permission" | Share the sheet with the service-account email as **Editor**. |
| Port 5000 is taken | That's macOS AirPlay Receiver. The app moves to the next free port, or you can turn AirPlay Receiver off in System Settings → General → AirDrop & Handoff. |
| No daily snapshot with Docker | The cron only runs on Vercel. Press **Sync sheet**, or call `/api/cron/okx` with `Authorization: Bearer $CRON_SECRET` from your own scheduler. |

## Project structure

```text
src/
  app/
    (app)/crypto/overview     Overview page
    (app)/crypto/dashboard    Dashboard page
    actions.ts                server actions (sheet writes, sync, P2P import)
    api/cron/okx              daily snapshot job
    login/  sheet/            login page, /sheet redirect to the Google Sheet
  components/                 cards, charts, dialogs (ui/ = shadcn)
  lib/
    google-sheets.ts          read / write the sheet
    okx.ts                    OKX read-only client
    portfolio.ts              formulas, formatting, date ranges
    load-portfolio.ts         loads sheet + OKX for a page
Dockerfile  compose.yaml  scripts/docker-up.sh
```

## Security

- The OKX key is **read-only**. The app never trades, transfers or withdraws.
- Secrets live only in `.env` (git-ignored) or in Vercel's environment variables, never in the code or the Docker image.
- If a key is ever exposed, revoke it and make a new one: for Google, under **Service account → Keys**; for OKX, under **Profile → API**.
