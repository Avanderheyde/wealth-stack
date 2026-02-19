# WealthStack Design Document

**Date:** 2026-02-18 | **Status:** Approved | **Version:** 1.0

---

## Overview

WealthStack is a self-hosted personal finance app -- a NerdWallet/Monarch alternative where you own your data. It runs as a SelfStack app on a home server (e.g., Mac Mini) and is accessible from anywhere via Cloudflare Tunnel.

**Core value:** Each user signs up for their own free Plaid Development credentials (100 linked Items, $0 cost). No central server, no middleman, no data sharing. Your bank data never touches anyone else's infrastructure.

## Architecture

Single Docker container running Next.js (App Router) with SQLite. One container, one volume, one port.

```
┌─────────────────────────────────────────────┐
│              Docker Container               │
│                                             │
│  ┌─────────────────────────────────────┐    │
│  │         Next.js (App Router)        │    │
│  │                                     │    │
│  │  ┌───────────┐  ┌───────────────┐   │    │
│  │  │  React UI │  │  API Routes   │   │    │
│  │  │ (pages)   │  │ /api/plaid    │   │    │
│  │  │           │  │ /api/accounts │   │    │
│  │  │ Dashboard │  │ /api/txns     │   │    │
│  │  │ Accounts  │  │ /api/budgets  │   │    │
│  │  │ Budgets   │  │ /api/sync     │   │    │
│  │  │ Sankey    │  │ /api/health   │   │    │
│  │  └───────────┘  └──────┬────────┘   │    │
│  │                        │            │    │
│  │              ┌─────────▼─────────┐  │    │
│  │              │   node-cron       │  │    │
│  │              │  (sync every 1hr) │  │    │
│  │              └─────────┬─────────┘  │    │
│  └────────────────────────┼────────────┘    │
│                           │                 │
│              ┌────────────▼──────────────┐  │
│              │     SQLite (volume)       │  │
│              │  accounts, transactions,  │  │
│              │  budgets, categories,     │  │
│              │  plaid_items, sync_log    │  │
│              └───────────────────────────┘  │
└─────────────────────────────────────────────┘
         │                          │
         ▼                          ▼
   Plaid API                 SelfStack Proxy
(user's own keys)       (wealthstack.selfstack.local)
```

### Why this approach

- SQLite handles millions of transactions for a single user without issue
- One container = minimal resource usage
- SQLite backup = copy a single file
- Perfectly matches SelfStack's `selfstack.yml` manifest expectations
- node-cron in the main process handles periodic syncing (no need for a separate worker)

## SelfStack Manifest

```yaml
name: wealthstack
display_name: WealthStack
description: Self-hosted personal finance. NerdWallet/Monarch alternative. Your data, your server.
version: 1.0.0
icon: icon.png

runtime:
  type: docker-compose
  entry: docker-compose.yml

expose:
  port: 3000
  health: /api/health

volumes:
  - data:/app/data

config:
  - key: PLAID_CLIENT_ID
    description: Your Plaid client ID (free at dashboard.plaid.com)
  - key: PLAID_SECRET
    description: Your Plaid secret key
  - key: PLAID_ENV
    default: development
    description: Plaid environment (development or production)
  - key: CURRENCY
    default: USD
    description: Default currency
  - key: SYNC_INTERVAL_MINUTES
    default: "60"
    description: How often to sync transactions (minutes)
```

## Data Model

### SQLite Schema

```sql
-- Plaid link tokens and metadata
plaid_items (
  id              TEXT PRIMARY KEY,
  institution_id  TEXT,
  institution_name TEXT,
  access_token    TEXT,            -- encrypted at rest (AES-256-GCM)
  cursor          TEXT,            -- Plaid sync cursor for incremental fetches
  last_synced_at  DATETIME,
  created_at      DATETIME
)

-- Bank/investment/credit accounts
accounts (
  id              TEXT PRIMARY KEY,
  plaid_item_id   TEXT REFERENCES plaid_items(id),
  plaid_account_id TEXT,
  name            TEXT,
  official_name   TEXT,
  type            TEXT,            -- checking, savings, credit, investment, loan
  subtype         TEXT,
  mask            TEXT,            -- last 4 digits
  current_balance REAL,
  available_balance REAL,
  currency        TEXT DEFAULT 'USD',
  hidden          INTEGER DEFAULT 0,
  updated_at      DATETIME
)

-- Transactions from Plaid
transactions (
  id              TEXT PRIMARY KEY,
  account_id      TEXT REFERENCES accounts(id),
  plaid_txn_id    TEXT UNIQUE,
  date            TEXT,            -- YYYY-MM-DD
  name            TEXT,            -- merchant name
  amount          REAL,            -- positive = money out, negative = money in
  category_id     INTEGER REFERENCES categories(id),
  plaid_category  TEXT,            -- Plaid's original category
  pending         INTEGER DEFAULT 0,
  notes           TEXT,
  created_at      DATETIME
)

-- User-defined spending categories
categories (
  id              INTEGER PRIMARY KEY,
  name            TEXT,
  parent_id       INTEGER REFERENCES categories(id),
  color           TEXT,            -- hex color for charts
  icon            TEXT,            -- emoji or icon name
  plaid_mappings  TEXT             -- JSON array of Plaid categories that auto-map here
)

-- Monthly budgets
budgets (
  id              INTEGER PRIMARY KEY,
  category_id     INTEGER REFERENCES categories(id),
  amount          REAL,
  month           TEXT,            -- YYYY-MM
  created_at      DATETIME
)

-- Sync history
sync_log (
  id              INTEGER PRIMARY KEY,
  plaid_item_id   TEXT REFERENCES plaid_items(id),
  synced_at       DATETIME,
  txns_added      INTEGER,
  txns_modified   INTEGER,
  txns_removed    INTEGER,
  status          TEXT,            -- success, error
  error_message   TEXT
)
```

### Key decisions

- **Plaid access tokens encrypted at rest** with AES-256-GCM, key derived from user-provided passphrase set during first-run setup.
- **Plaid sync cursor** enables incremental fetches via `/transactions/sync` -- each sync only gets new/modified/removed transactions.
- **Category auto-mapping** via `plaid_mappings` JSON array on each category (e.g., `["Food and Drink > Restaurants"]`). New transactions auto-categorize.
- **Amount convention:** positive = expense (money out), negative = income (money in). Matches Plaid's convention.
- **Month as TEXT** (`YYYY-MM`) for budgets. Simple to query.

## Plaid Integration

### First-Run Setup

1. User installs WealthStack via SelfStack
2. First launch shows setup wizard
3. Step 1: Get free Plaid keys (link to dashboard.plaid.com with instructions)
4. Step 2: Set encryption passphrase
5. Step 3: Link first account via Plaid Link UI
6. Dashboard loads with data

### Plaid Link Flow

1. Frontend requests link token from `/api/plaid/link-token`
2. API calls Plaid `/link/token/create`, returns token
3. User completes Plaid Link UI (selects bank, logs in)
4. Frontend sends `public_token` to `/api/plaid/exchange`
5. API exchanges for `access_token` via Plaid, encrypts and stores
6. API fetches accounts via `/accounts/get`, stores in DB
7. API runs initial transaction sync via `/transactions/sync`

### Periodic Sync (node-cron)

Every `SYNC_INTERVAL_MINUTES` (default 60 minutes):

1. For each `plaid_item`:
   - Call `/transactions/sync` with stored cursor
   - Process added/modified/removed transactions
   - Auto-categorize new transactions via plaid_mappings
   - Update cursor and last_synced_at
   - Refresh account balances via `/accounts/get`
2. Log result to sync_log
3. On error (e.g., token expired): log error, surface in dashboard as "needs reconnection"

### Manual Sync

"Sync Now" button calls `POST /api/sync`, runs the same logic immediately.

## UI Design

### Pages

| Route | Purpose |
|---|---|
| `/` | Dashboard -- net worth chart, account summary, recent transactions, budget progress |
| `/accounts` | All accounts grouped by type with subtotals |
| `/transactions` | Full transaction table with search, filter, sort, bulk categorize |
| `/budgets` | Budget setup and progress bars |
| `/cashflow` | Full-page Sankey diagram |
| `/settings` | Plaid keys, linked accounts, sync config |
| `/setup` | First-run wizard (only shown once) |

### Account Grouping

Accounts are grouped into four sections based on Plaid's `type` field:

| WealthStack Group | Plaid `type` | Subtypes |
|---|---|---|
| Cash | `depository` | checking, savings, money market, paypal, venmo, cashapp |
| Investments | `investment` | 401k, IRA, roth, brokerage, HSA, crypto |
| Credit Cards | `credit` | credit card |
| Loans | `loan` | mortgage, student, auto, personal, home equity |

Net Worth = Cash + Investments + Credit Cards + Loans

### Dashboard Layout

- **Net worth card** with line chart (6mo / 1yr / all time toggle), assets vs. liabilities
- **Accounts summary** showing balances per account
- **This month card** with income, spending, amount saved, top categories
- **Recent transactions** list
- **Budget progress** bars with spent vs. limit

### Sankey / Cash Flow

Full-page D3-sankey diagram for a selected month:
- Left: income sources (transactions with negative amounts, grouped)
- Right: spending categories
- Flow width proportional to dollar amount
- Color-coded by category
- Hover shows exact amounts

### Transactions Table

- Search by merchant name
- Filter by account, category, date range, amount range
- Sort by date, amount, merchant
- Inline category reassignment
- Bulk categorize
- 50 per page with pagination

### UI Tech

| Concern | Library |
|---|---|
| Charts (line, bar, pie) | Recharts |
| Sankey diagram | d3-sankey |
| Data table | TanStack Table |
| Styling | Tailwind CSS |
| Dark mode | System preference default, toggle in settings |

## API Routes

| Route | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Health check for SelfStack |
| `/api/setup/status` | GET | Has first-run setup been completed? |
| `/api/setup/complete` | POST | Save Plaid keys + encryption passphrase |
| `/api/plaid/link-token` | POST | Create Plaid Link token |
| `/api/plaid/exchange` | POST | Exchange public_token for access_token |
| `/api/plaid/items` | GET | List linked institutions |
| `/api/plaid/items/:id` | DELETE | Unlink an institution |
| `/api/sync` | POST | Trigger manual sync |
| `/api/sync/status` | GET | Last sync time + status per institution |
| `/api/accounts` | GET | All accounts grouped by type |
| `/api/accounts/:id` | PATCH | Update account (hide/unhide, custom name) |
| `/api/accounts/networth` | GET | Net worth history time series |
| `/api/transactions` | GET | List with filters: account, category, date range, search, sort, page |
| `/api/transactions/:id` | PATCH | Update category, add notes |
| `/api/transactions/bulk-categorize` | POST | Assign category to multiple transactions |
| `/api/categories` | GET | All categories with subcategories |
| `/api/categories` | POST | Create category |
| `/api/categories/:id` | PATCH | Update category |
| `/api/categories/:id` | DELETE | Delete category |
| `/api/budgets` | GET | Budgets for a month |
| `/api/budgets` | POST | Create/update budget |
| `/api/budgets/:id` | DELETE | Remove a budget |
| `/api/budgets/summary` | GET | Spent vs. budget per category for a month |
| `/api/cashflow` | GET | Sankey data for a month |

### Conventions

- JSON responses: `{ data: ... }` on success, `{ error: "message" }` on failure
- Pagination: `?page=1&limit=50` returns `{ data, total, page, pages }`
- Dates as `YYYY-MM-DD` strings

## Docker Packaging

### Dockerfile

Multi-stage build using Next.js standalone output (~30MB image):

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
ENV NODE_ENV=production
ENV DATA_DIR=/app/data
EXPOSE 3000
CMD ["node", "server.js"]
```

### docker-compose.yml

```yaml
services:
  wealthstack:
    build: .
    ports:
      - "${HOST_PORT:-3000}:3000"
    volumes:
      - data:/app/data
    environment:
      - PLAID_CLIENT_ID=${PLAID_CLIENT_ID}
      - PLAID_SECRET=${PLAID_SECRET}
      - PLAID_ENV=${PLAID_ENV:-development}
      - CURRENCY=${CURRENCY:-USD}
      - SYNC_INTERVAL_MINUTES=${SYNC_INTERVAL_MINUTES:-60}
    restart: unless-stopped

volumes:
  data:
```

### Data volume contents

```
/app/data/
├── wealthstack.db       # SQLite database
├── encryption.key       # Derived key file
└── sync.lock            # Prevents concurrent syncs
```

### Key dependencies

| Package | Purpose |
|---|---|
| next | Framework |
| better-sqlite3 | SQLite driver |
| plaid | Official Plaid Node SDK |
| node-cron | Scheduled sync |
| recharts | Line/bar/pie charts |
| d3-sankey | Sankey diagram |
| @tanstack/react-table | Data table |
| tailwindcss | Styling |

## Project Structure

```
wealthstack/
├── selfstack.yml
├── docker-compose.yml
├── Dockerfile
├── icon.png
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx              # Dashboard
│   │   ├── accounts/
│   │   ├── transactions/
│   │   ├── budgets/
│   │   ├── cashflow/
│   │   ├── settings/
│   │   ├── setup/
│   │   └── api/
│   │       ├── health/
│   │       ├── plaid/
│   │       ├── sync/
│   │       ├── accounts/
│   │       ├── transactions/
│   │       ├── categories/
│   │       ├── budgets/
│   │       └── cashflow/
│   ├── lib/
│   │   ├── db.ts
│   │   ├── plaid.ts
│   │   ├── sync.ts
│   │   ├── crypto.ts
│   │   ├── scheduler.ts
│   │   ├── categories.ts
│   │   └── types.ts
│   └── components/
│       ├── Dashboard/
│       ├── AccountCard.tsx
│       ├── TransactionTable.tsx
│       ├── BudgetBar.tsx
│       ├── SankeyChart.tsx
│       ├── NetWorthChart.tsx
│       └── PlaidLink.tsx
├── public/
├── tailwind.config.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```
