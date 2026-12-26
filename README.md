# Trading in DNA

**Trading in DNA** is a full-stack MERN trading platform for Indian markets. It combines a trading journal, live market dashboard, admin trade-signal system, and real-time charting in one dark fintech-style web app.

> Day 1 build log is included below with everything implemented today.

---

## What We Built (Day 1)

### 1. Project Setup (MERN)
- Created full project structure with separate `client/` and `server/` apps.
- Backend: Node.js, Express.js, MongoDB/Mongoose, Socket.IO, JWT auth.
- Frontend: React + Vite + Tailwind CSS + React Router + Axios.
- Added environment config (`server/.env.example`) and npm scripts.
- Database name used: `trading_in_dna`.

### 2. Backend Foundation (Phase 1 / Phase 2)
- MongoDB connection setup.
- Mongoose schemas/models:
  - `User`
  - `ClientTrade`
  - `HabitRule`
  - `AdminSignal`
  - `MarketBias`
  - `Notification`
  - `JournalSetting`
- Auth APIs with JWT:
  - Client register/login
  - Admin login
  - Admin register (invite-key gated)
- Role-based middleware (`admin` / `client`).
- Central error handling and async handler utilities.

### 3. Trading Journal Backend
- Client trade CRUD APIs.
- Auto calculation on server side (source of truth):
  - Gross P&L
  - Net P&L
  - Charges
  - Risk/Reward (RR)
  - Trade outcome
- Journal summary API.
- Habit/feedback services for smart trade feedback.
- Notification creation and notification APIs.

### 4. Market Data + Live Ticker
- Global market ticker for:
  - NIFTY 50
  - BANK NIFTY
  - SENSEX
  - FINNIFTY
  - INDIA VIX
- Pluggable market-data service with modes:
  - `yahoo` (free fallback, delayed)
  - `nse` (direct NSE attempt; fallback when blocked)
  - `mock` (offline demo)
  - `provider` (broker WebSocket feed)
- Market endpoints:
  - `/api/market/ticker`
  - `/api/market/quotes`
  - `/api/market/candles`
  - `/api/market/bias` (current/history/set)
- Socket.IO real-time broadcast for ticker updates.

### 5. Admin Signal System (Phase 3)
- Admin signal publish/close/manage APIs.
- Signal points/performance service.
- Proof image upload support (Multer local uploads).
- Socket events for:
  - new admin trade/signal
  - trade closed
  - market bias updated
  - client feedback alerts

### 6. Frontend App (Phase 4)
- React app with protected routes and role routes.
- Auth context + Socket context + app providers.
- Dark fintech UI layout:
  - `AppLayout`
  - `TopNavbar`
  - `MarketTicker`
  - `StatCard`
- Client pages:
  - Dashboard
  - Journal
  - Live Signals
  - Notifications
- Admin pages:
  - Dashboard
  - Clients
  - Client Detail
  - Signal Control
  - Journal Settings
- Axios API layer + utility formatting.

### 7. Admin Auth / Access
- Dedicated admin pages:
  - `/admin/login`
  - `/admin/register`
- Admin register protected by server-side invite key (`ADMIN_REGISTER_KEY`).
- Public register creates client accounts only.
- Seed script for admin creation (`npm run seed:admin`).

### 8. Live Nifty Chart (Major Work Today)
- Added live chart component for NIFTY/BANKNIFTY/SENSEX/FINNIFTY/INDIAVIX.
- Chart supports candlestick view (Lightweight Charts) and TradingView embed toggle.
- Added index selector and timeframe selector.
- Chart data API wired to backend candles endpoint.
- Live updates via Socket.IO.

#### Chart Upgrades Done
- Single timeframe selector UX (simplified).
- Timeframe options:
  - 1 Min, 5 Min, 15 Min, 30 Min, 1 Hour, 1 Day, 1 Week, 1 Month
- Max available history loading (by selected timeframe).
- Indicators added:
  - EMA 20
  - EMA 50
  - Volume
- Manual price level marking added (add/clear horizontal levels).
- IST time formatting fixed on chart axis/crosshair.
- Fixed duplicate monthly candle issue (Yahoo partial same-month candle merge).

### 9. Angel One SmartAPI Live Market Integration
- Implemented Angel One provider service (market data mode):
  - WebSocket v2 live feed
  - TOTP-based auto login flow support
  - Session/token handling for market feed
  - Real-time LTP/tick handling
  - Candle/quote merge logic
- Added provider selection in market ticker service:
  - `MARKET_PROVIDER=angelone` / `upstox`
  - `MARKET_TICKER_MODE=provider`
- Frontend shows provider live badge/status (Angel One live).
- Fallback behavior kept (Yahoo/history fallback where needed).

### 10. Upstox Provider Preparation (Scaffold)
- Upstox provider service added as broker feed option (token-based market feed setup).
- Market ticker service supports provider switching.

### 11. Fixes / Debugging Done Today
- Fixed duplicate backend process issue causing:
  - `EADDRINUSE: port 5000`
  - Vite proxy `ECONNRESET` on `/api/auth/login`
- Cleaned duplicate Node/Vite watcher processes and verified health/login through proxy.
- Fixed chart time display issue (IST formatting / timestamp handling).
- Fixed monthly duplicate/extra candle issue by deduping same period candles.
- Verified backend health and market endpoints after restarts.

---

## Features

### Client Features
- Client auth (register/login)
- Role-protected client dashboard
- Trading journal (CRUD)
- Auto P&L / charges / RR calculations
- Smart feedback & habit tracking
- Notifications
- Live signals page
- Live market ticker
- Live index chart (candles + TradingView mode)

### Admin Features
- Admin auth (login/register with invite key)
- Admin dashboard stats
- Client list and client detail monitoring
- Signal control (publish/close/manage)
- Journal settings management
- Market bias control (broadcast to clients)
- Proof upload for signals/trades
- Performance/signal points tracking

### Market/Realtime Features
- Real-time Socket.IO updates
- Angel One live market ticks (provider mode)
- Historical candles with timeframe selection
- EMA/Volume/Price levels on chart
- IST-based market/chart time display

---

## Tech Stack

**Frontend**
- React (Vite)
- Tailwind CSS
- React Router
- Axios
- Socket.IO Client
- Lightweight Charts

**Backend**
- Node.js
- Express.js
- MongoDB + Mongoose
- Socket.IO
- JWT (`jsonwebtoken`)
- bcryptjs
- Multer
- dotenv
- cors
- ws / protobufjs (market feed support)

---

## Project Structure

```text
Trading-In-DNA/
  client/                 # React frontend
    src/
      api/
      components/
      context/
      pages/
      utils/
  server/                 # Express backend
    config/
    controllers/
    middleware/
    models/
    protos/
    routes/
    scripts/
    services/
    socket/
    utils/
    .env.example
  .gitignore
  README.md
```

---

## Environment Variables (Server)

Create `server/.env` from `server/.env.example` and set values locally (do not commit secrets).

```env
PORT=5000
MONGO_URI=
JWT_SECRET=
CLIENT_URL=http://localhost:5173
ADMIN_REGISTER_KEY=

# Market data
MARKET_TICKER_MODE=yahoo
MARKET_PROVIDER=angelone
TICKER_INTERVAL_MS=10000

# Angel One SmartAPI (market data)
ANGELONE_API_KEY=
ANGELONE_CLIENT_CODE=
ANGELONE_PASSWORD=
ANGELONE_TOTP_SECRET=
ANGELONE_JWT_TOKEN=
ANGELONE_FEED_TOKEN=
ANGELONE_REFRESH_TOKEN=

# Upstox (optional provider)
UPSTOX_ACCESS_TOKEN=
```

---

## Local Development Setup

### 1. Install dependencies

```bash
cd server
npm install

cd ../client
npm install
```

### 2. Configure backend env
- Copy `server/.env.example` to `server/.env`
- Fill required values (MongoDB, JWT, admin key, market provider credentials)

### 3. Start backend

```bash
cd server
npm run dev
```

### 4. Start frontend

```bash
cd client
npm run dev
```

### 5. Open app
- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:5000/api/health`

---

## Admin Setup

- Create admin using seed script:

```bash
cd server
npm run seed:admin
```

- Or use admin register page (if `ADMIN_REGISTER_KEY` is configured):
  - `/admin/register`
  - `/admin/login`

---

## Notes / Current Behavior

- Market live ticks depend on provider credentials and market hours.
- When market is closed, last traded/last available data may be shown.
- Historical candle availability depends on data source and interval limits.
- Local uploads are stored in `server/uploads/` (gitignored).

---

## Security / Privacy

- Do **not** commit `.env` files or API credentials.
- Do **not** share API keys, passwords, PINs, TOTP secrets, JWT tokens, or refresh tokens.
- This README intentionally excludes all private credentials and personal secrets.

---

## Day 1 Status

✅ MERN app structure completed  
✅ Admin + Client panels implemented  
✅ Journal + signals + notifications working  
✅ Live chart + market ticker integrated  
✅ Angel One live market provider integrated  
✅ Chart timeframe/indicator/level upgrades completed  
✅ Major local bugs fixed  
✅ GitHub upload completed
