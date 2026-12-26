# Trading In DNA (MERN)

A full-stack MERN trading platform with:
- a **Client Trading Journal** (P&L, charges, habits, feedback),
- a **Live Admin Signal Platform** (Nifty market bias + trade signals + proof + auto points),
- a **3-Panel Hierarchy**: **Owner → Admin (Research Analyst) → Client (Trader)**,
- real-time updates with **Socket.IO**,
- a live **IST (Asia/Kolkata) date/time clock** in the top-right corner of the website.

This README documents the full project: features, setup, environment variables, roles, schemas, API map, and system diagrams.

---

## Screenshots

### Owner Panel

| Owner Dashboard | Admin Detail View |
|---|---|
| ![Owner Dashboard](docs/screenshots/owner-dashboard-v2.png) | ![Owner Admin Detail](docs/screenshots/owner-admin-detail-v2.png) |

### Admin Panel

| Admin Screen 1 | Admin Screen 2 |
|---|---|
| ![Admin Screen 1](docs/screenshots/admin-screen-1-v2.png) | ![Admin Screen 2](docs/screenshots/admin-screen-2-v2.png) |

| Admin Screen 3 | Admin Screen 4 |
|---|---|
| ![Admin Screen 3](docs/screenshots/admin-screen-3-v2.png) | ![Admin Screen 4](docs/screenshots/admin-screen-4-v2.png) |

| Admin Screen 5 | Admin Screen 6 |
|---|---|
| ![Admin Screen 5](docs/screenshots/admin-screen-5-v2.png) | ![Admin Screen 6](docs/screenshots/admin-screen-6-v2.png) |

### Client Screens

| Client Screen A | Client Screen B |
|---|---|
| ![Client Screen A](docs/screenshots/client-screen-top-1-v2.png) | ![Client Screen B](docs/screenshots/client-screen-top-2-v2.png) |

| Screen 1 | Screen 2 |
|---|---|
| ![App Screenshot 1](docs/screenshots/app-screen-1-v2.png) | ![App Screenshot 2](docs/screenshots/app-screen-2-v2.png) |

| Screen 3 | Screen 4 |
|---|---|
| ![App Screenshot 3](docs/screenshots/app-screen-3-v2.png) | ![App Screenshot 4](docs/screenshots/app-screen-4-v2.png) |

| Screen 5 | Screen 6 |
|---|---|
| ![App Screenshot 5](docs/screenshots/app-screen-5-v2.png) | ![App Screenshot 6](docs/screenshots/app-screen-6-v2.png) |

---

## 1) Tech Stack

### Frontend (Client)
- React 18
- Vite
- React Router
- Tailwind CSS
- Axios
- Socket.IO Client
- Lightweight Charts / TradingView widget (for chart view)

### Backend (Server)
- Node.js
- Express.js
- MongoDB + Mongoose
- JWT Authentication
- bcryptjs (password hashing)
- Socket.IO (real-time events)
- Multer (signal proof image upload)
- Angel One / Upstox / Yahoo market data support (configurable)

### Database
- MongoDB (local or remote)

---

## 2) Core Features (Complete)

## A. Authentication & Role Access
- Client public signup/login.
- Admin login (admin accounts are managed by Owner).
- Owner secret login route: `/owner-login`.
- JWT-based authentication.
- Live DB auth check on every protected request (`isActive` check).
- Disabled admin/account is blocked immediately with `403` + message: `"You are not authorized"`.
- Instant force logout via Socket.IO when owner disables an admin.

## B. Client Panel (Trader)
- Personal trading journal (add/edit/delete trades).
- Auto P&L and charges calculation (brokerage/taxes/charges/net P&L).
- Smart feedback/notifications.
- Good/Bad habits tracking and habit summary.
- Live market bias view (from assigned admin).
- Live signals view (from assigned admin).
- Notifications page.
- Suggested Research Analysts section (for unassigned/organic clients).
- Follow/Select analyst action.
- Verified review system (only connected client can review assigned admin, 1 review per admin-client pair, editable by upsert).

## C. Admin Panel (Research Analyst)
- Existing admin dashboard and controls.
- Nifty live chart / market view.
- Market bias publish/update.
- Trade signal publish/close.
- Target hit / SL hit close flow.
- Auto points calculation (win/loss/net points).
- Proof image upload for closed signals.
- Client monitoring and mistake analytics.
- **Scoped data access**: admin sees only their own assigned clients (`assignedAdminId === admin._id`).
- Admin signals/bias are sent only to that admin's connected clients.
- My Referral & Earnings widget:
  - referral code/link
  - referral clicks
  - referral signups
  - organic clients
  - read-only commission rates
  - commission ledger summary
- Accuracy is auto-calculated from closed trades (no manual win-rate editing).

## D. Owner Panel (Super Admin)
- Owner account is created only via backend seed script / env (no public signup).
- Master dashboard stats:
  - total admins (active/disabled)
  - total clients (referral/organic/unassigned)
  - total platform trades
  - pending/paid commissions
- Create admin accounts.
- Enable/Disable admin (instant kick-out on disable).
- Generate/regenerate per-admin referral code/link.
- Set per-admin commission rates:
  - referral commission %
  - organic commission %
- Commission ledger (monthly rows, pending/paid status).
- View all admins, all clients, and drill-down details.
- Transfer/assign client to another active admin.

## E. Referral & Organic Assignment Flow
- Public client signup supports referral code via URL: `/signup?ref=RA_XXXX`
- Signup page auto-fills referral code from URL.
- Signup page also supports manual referral code entry (optional).
- Referral click tracking endpoint records link clicks.
- If valid active admin referral code is used:
  - client is auto-assigned to that admin
  - `acquisitionSource = referral`
- If no/invalid referral code:
  - client remains unassigned (organic path)
  - client can select an active analyst from dashboard suggestions

## F. Real-Time (Socket.IO)
- User room join: `user:<userId>`
- Role room join: `role:<role>`
- Admin room join: `admin_room_<adminId>`
- Client joins assigned admin room (`admin_room_<assignedAdminId>`)
- Real-time events:
  - `new_admin_trade`
  - `trade_closed`
  - `market_bias_updated`
  - `ticker_update`
  - `force_logout` (disabled/kicked-out account)

## G. UI/UX Extras
- Live IST date & time in top-right corner (Asia/Kolkata, updates every second).
- Role-based navigation (Owner/Admin/Client).
- Protected frontend routes.

---

## 3) Project Structure

```text
.
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── api/                    # Axios instance
│   │   ├── components/
│   │   │   ├── common/             # ProtectedRoute, shared components
│   │   │   ├── layout/             # AppLayout, TopNavbar, MarketTicker
│   │   │   └── signals/            # Trading/chart components
│   │   ├── context/                # AuthContext, SocketContext
│   │   ├── pages/
│   │   │   ├── auth/               # Client/Admin/Owner auth pages
│   │   │   ├── client/             # Client dashboard, journal, signals, notifications
│   │   │   ├── admin/              # Admin dashboard, clients, signals, settings
│   │   │   └── owner/              # Owner dashboard + drill-down pages
│   │   ├── App.jsx                 # Frontend routes
│   │   └── main.jsx
│   └── package.json
│
├── server/                         # Node/Express backend
│   ├── config/                     # DB config
│   ├── controllers/                # Auth, admin, owner, analyst, signal, market, journal, etc.
│   ├── middleware/                 # auth, role, upload, error handler
│   ├── models/                     # Mongoose schemas
│   ├── routes/                     # API routes
│   ├── scripts/                    # seed scripts (admin/owner)
│   ├── services/                   # market ticker/provider, notifications, habits, analysis
│   ├── socket/                     # socket.io setup + events
│   ├── uploads/                    # proof image uploads (local)
│   ├── app.js
│   ├── index.js
│   └── package.json
│
└── README.md
```

---

## 4) 3-Panel Hierarchy Diagram (Owner → Admin → Client)

```text
                           +----------------------+
                           |        OWNER         |
                           |  (Super Admin)       |
                           | - creates admins     |
                           | - sets commission    |
                           | - generates referral |
                           | - views all data     |
                           | - disable/enable     |
                           +----------+-----------+
                                      |
                    creates / manages / monitors
                                      |
        +-----------------------------+-----------------------------+
        |                                                           |
+-------v------------------+                             +----------v-----------------+
| ADMIN (Research Analyst) |                             | ADMIN (Research Analyst)   |
| - own clients only       |                             | - own clients only         |
| - publish bias/signals   |                             | - publish bias/signals     |
| - close signals + proof  |                             | - close signals + proof    |
| - sees own referrals     |                             | - sees own referrals       |
+-------+------------------+                             +----------+-----------------+
        |                                                           |
  assigned clients only                                      assigned clients only
        |                                                           |
+-------v------------------+                             +----------v-----------------+
| CLIENT (Trader)          |                             | CLIENT (Trader)            |
| - own journal only       |                             | - own journal only         |
| - own habits/notifications|                            | - own habits/notifications |
| - sees assigned admin    |                             | - sees assigned admin      |
|   signals/bias only      |                             |   signals/bias only        |
+--------------------------+                             +----------------------------+

Important:
- Owner can see all admins and all clients.
- Admin can see only assigned clients.
- Client can see only their own data.
- Client signals/bias come only from assigned admin.
```

---

## 5) Working Diagram (Main System Flow)

```text
[User Browser / React App]
        |
        |  HTTP (Axios) + JWT
        v
[Express API Server] -----------------------> [MongoDB]
        |                                        |
        | Socket.IO (real-time rooms/events)     | Mongoose Models
        v                                        |
[Socket.IO Server] <-----------------------------+
        |
        +--> emits to user:<id>, role:<role>, admin_room_<adminId>


Signup/Assignment Flow:
-----------------------
Client opens /signup?ref=RA_CODE
    -> frontend tracks referral click (POST /api/analysts/referral/track/:code)
    -> client submits signup (code auto-filled or manual)
    -> backend validates referral code
        -> valid active admin: assign client to admin (referral)
        -> invalid/no code: create client as unassigned (organic)
    -> client logs in
        -> if assigned: receives admin signals/bias
        -> if unassigned: sees suggested analysts and can select one


Admin Signal Flow:
------------------
Admin creates signal
    -> saved in DB (AdminSignal)
    -> notifications created for assigned clients
    -> socket emit to admin_room_<adminId> (new_admin_trade)

Admin closes signal (TARGET_HIT / SL_HIT / CLOSED)
    -> points auto-calculated
    -> signal updated
    -> notifications created for assigned clients
    -> socket emit to admin_room_<adminId> (trade_closed)


Owner Disable Admin Flow:
-------------------------
Owner toggles admin to disabled
    -> DB: admin.isActive = false
    -> backend emits force_logout to user:<adminId>
    -> admin sockets disconnected
    -> any next API request fails with 403 "You are not authorized"
    -> admin frontend logs out and shows message
```

---

## 6) Active / Real-Time Diagram (Live System)

```text
                        LIVE / ACTIVE CONNECTIONS

Client Browser  ---socket connect (JWT)---+
Admin Browser   ---socket connect (JWT)---+--> Socket.IO Server
Owner Browser   ---socket connect (JWT)---+

Server validates socket user (JWT + DB isActive check)
    |
    +--> joins user:<id>
    +--> joins role:<role>
    +--> if client has assignedAdminId -> joins admin_room_<assignedAdminId>
    +--> if admin -> joins admin_room_<adminId>


Real-time active events:
- ticker_update          -> broadcast market ticker
- market_bias_updated    -> admin_room_<adminId> (assigned clients + admin room)
- new_admin_trade        -> admin_room_<adminId>
- trade_closed           -> admin_room_<adminId>
- force_logout           -> user:<id> (disabled account)


Top-right live clock (UI):
- Browser updates every 1 second using Intl.DateTimeFormat
- Time zone: Asia/Kolkata (IST)
- This is a frontend live clock (not socket dependent)
```

---

## 7) Roles & Permissions

## Owner
- Can login only from `/owner-login`
- Can create admins
- Can enable/disable admins
- Can generate referral links
- Can set commission rates
- Can view all admins/clients/trades/mistakes/signals/commissions
- Can assign/transfer clients to active admins

## Admin (Research Analyst)
- Can login from `/admin/login`
- Can manage own signals and market bias
- Can view only assigned clients and their analytics
- Can view own referral/commission summary (read-only)
- Cannot manually edit win rate/accuracy (auto-calculated)

## Client (Trader)
- Can signup/login publicly
- Can use only own journal/notifications/habits
- Can see only assigned admin's signals/bias
- Can select analyst (if unassigned)
- Can submit verified review for connected analyst only

---

## 8) Environment Variables (Server)

Create `server/.env` (or copy from `server/.env.example`).

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/trading_in_dna
JWT_SECRET=change_this_to_a_long_random_secret
CLIENT_URL=http://localhost:5173

# Required to allow legacy admin self-register endpoint logic (currently blocked by business rule)
ADMIN_REGISTER_KEY=change_this_admin_signup_key

# Owner (super admin) account is provisioned ONLY via seed script (no public signup).
# Run: npm run seed:owner
OWNER_NAME=Owner
OWNER_EMAIL=owner@tradingindna.com
OWNER_PASSWORD=change_this_owner_password

# Market data mode
MARKET_TICKER_MODE=yahoo
MARKET_PROVIDER=angelone
TICKER_INTERVAL_MS=10000

# Angel One (optional)
ANGELONE_API_KEY=
ANGELONE_CLIENT_CODE=
ANGELONE_REFRESH_TOKEN=
ANGELONE_TOTP_SECRET=
ANGELONE_PASSWORD=
ANGELONE_JWT_TOKEN=
ANGELONE_FEED_TOKEN=

# Upstox (optional)
UPSTOX_ACCESS_TOKEN=

# AI (optional)
NVIDIA_API_KEY=
NVIDIA_MODEL=meta/llama-3.1-70b-instruct
GEMINI_API_KEY=
GEMINI_MODEL=gemini-1.5-flash
# OPENAI_API_KEY=
# OPENAI_MODEL=gpt-4o-mini
```

## 9) Environment Variables (Client)

Optional `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

If not set, client uses `/api` (works with Vite proxy in dev).

---

## 10) Installation & Setup

## Prerequisites
- Node.js (LTS recommended)
- npm
- MongoDB (local or Atlas)

## Step 1: Install dependencies

```bash
# from project root
cd server
npm install

cd ../client
npm install
```

## Step 2: Configure server env

```bash
cd server
# create .env and fill values (see section 8)
```

## Step 3: Seed Owner account (required for Owner panel)

```bash
cd server
npm run seed:owner
```

## Step 4: (Optional) Seed admin account

```bash
cd server
npm run seed:admin
```

## Step 5: Run backend

```bash
cd server
npm run dev
```

Backend default: `http://localhost:5000`

## Step 6: Run frontend

```bash
cd client
npm run dev
```

Frontend default: `http://localhost:5173`

---

## 11) Important URLs (Frontend)

- Client Login: `/login`
- Client Register: `/register` or `/signup`
- Client Register with referral: `/signup?ref=RA_XXXX`
- Admin Login: `/admin/login`
- Owner Login (secret): `/owner-login`
- Client Dashboard: `/client`
- Admin Dashboard: `/admin`
- Owner Dashboard: `/owner`

---

## 12) Scripts

## Server (`server/package.json`)
- `npm run dev` → start backend with watch mode
- `npm start` → start backend
- `npm run seed:admin` → create/promote admin
- `npm run seed:owner` → create/promote owner

## Client (`client/package.json`)
- `npm run dev` → start Vite dev server
- `npm run build` → production build
- `npm run preview` → preview production build

---

## 13) Database Schemas (Mongoose)

## A. User (`server/models/User.js`)
Stores Owner/Admin/Client accounts.

```js
{
  name: String,
  email: String (unique),
  password: String (hashed, select:false),
  role: "owner" | "admin" | "client",
  isActive: Boolean (default true),
  avatarUrl: String,
  phone: String,
  lastLoginAt: Date,

  tradingProfile: {
    dailyMaxLoss: Number,
    dailyMaxTrades: Number,
    defaultBrokeragePerOrder: Number,
    defaultRiskReward: Number
  },

  // 3-panel hierarchy fields
  assignedAdminId: ObjectId (ref User, nullable),
  acquisitionSource: "referral" | "organic" | null,
  referralCode: String (unique partial index when string),
  referralClicks: Number,

  commissionRates: {
    referralPercent: Number,
    organicPercent: Number
  },

  analystProfile: {
    bio: String,
    tradingStyle: String,
    sebiRegNo: String
  }
}
```

## B. ClientTrade (`server/models/ClientTrade.js`)
Stores client journal trades and calculated metrics.

```js
{
  user: ObjectId (ref User),
  tradeDate, marketSegment, instrument, symbol, expiry, strikePrice, optionType,
  tradeType, quantity, lotSize,
  entryPrice, exitPrice,
  stopLossPrice, targetPrice,
  brokerage, exchangeCharges, sebiCharges, gst, stt, otherCharges,
  grossPnl, netPnl, totalCharges, riskRewardRatio, outcome,
  holdingMinutes, strategyTag, setupQuality,
  emotionTag, emotionTags[],
  followedStopLoss, followedPlan,
  notes, screenshotUrl
}
```

## C. AdminSignal (`server/models/AdminSignal.js`)
Stores admin-published trade signals.

```js
{
  createdBy: ObjectId (ref User),
  contract, indexName, expiry, strike, optionType,
  action: "BUY" | "SELL",
  entryPrice, stopLoss, target1, target2,
  exitPrice,
  logicRemarks,
  status: "ACTIVE" | "TARGET_HIT" | "SL_HIT" | "CLOSED",
  resultType: "WIN" | "LOSS" | "BREAKEVEN" | "PENDING",
  points, winPoints, lossPoints,
  proofImageUrl, proofPublicId, proofNote,
  publishedAt, closedAt, notifiedAt
}
```

## D. MarketBias (`server/models/MarketBias.js`)
Stores market bias (per admin).

```js
{
  bias: "BULLISH" | "BEARISH" | "SIDEWAYS" | "NO_TRADE",
  note,
  indexName,
  isCurrent,
  effectiveDate,
  updatedBy: ObjectId (ref User)
}
```

## E. Notification (`server/models/Notification.js`)
Stores in-app notifications.

```js
{
  user: ObjectId (ref User, nullable),
  audience: "USER" | "ALL_CLIENTS" | "ALL_ADMINS",
  type: "TRADE_FEEDBACK_GOOD" | "TRADE_FEEDBACK_WARNING" | "ADMIN_SIGNAL_NEW" | "ADMIN_SIGNAL_CLOSED" | "MARKET_BIAS_UPDATED" | "ANNOUNCEMENT" | "SYSTEM",
  title,
  message,
  meta: { tradeId, signalId, biasId, link, severity },
  isRead,
  readAt
}
```

## F. JournalSetting (`server/models/JournalSetting.js`)
Stores admin-configured journal rules/tags/announcements.

```js
{
  type: "RULE" | "TAG" | "ANNOUNCEMENT" | "CHECKLIST",
  label,
  value,
  description,
  config: {},
  isActive,
  priority,
  createdBy: ObjectId (ref User)
}
```

## G. AdminReview (`server/models/AdminReview.js`)
Verified client reviews for assigned admin.

```js
{
  clientId: ObjectId (ref User),
  adminId: ObjectId (ref User),
  rating: Number (1-5),
  comment: String
}
// Unique compound index: { clientId: 1, adminId: 1 }
```

## H. CommissionLedger (`server/models/CommissionLedger.js`)
Monthly commission records per admin.

```js
{
  adminId: ObjectId (ref User),
  month: "YYYY-MM",
  referralClientsCount: Number,
  organicClientsCount: Number,
  totalAmount: Number,
  status: "Pending" | "Paid",
  notes: String,
  paidAt: Date
}
// Unique compound index: { adminId: 1, month: 1 }
```

## I. TradeFeedback (`server/models/TradeFeedback.js`)
Stores per-trade feedback messages.

```js
{
  user: ObjectId (ref User),
  trade: ObjectId (ref ClientTrade),
  feedbackType: "GOOD" | "WARNING" | "INFO",
  title,
  message,
  tags: [],
  metricsSnapshot: {},
  isRead
}
```

---

## 14) API Map (High-Level)

## Auth (`/api/auth`)
- `POST /register` (client signup, supports referral code)
- `POST /login` (client login)
- `POST /admin/login`
- `POST /owner/login`
- `POST /admin/register` (blocked by business rule; admins created by owner)
- `GET /me` (protected)
- `PATCH /profile` (protected)

## Owner (`/api/owner`, owner only)
- `GET /stats`
- `GET /admins`
- `POST /admins`
- `GET /admins/:id`
- `PATCH /admins/:id`
- `PATCH /admins/:id/toggle-active`
- `POST /admins/:id/referral-code`
- `GET /clients`
- `GET /clients/:id`
- `POST /clients/:id/assign-admin`
- `GET /commissions`
- `POST /commissions`
- `PATCH /commissions/:id/status`

## Admin (`/api/admin`, admin only)
- `GET /stats` (scoped to assigned clients)
- `GET /clients` (scoped)
- `GET /clients/:id` (scoped)
- `GET /referral-stats` (my referral/earnings)
- `GET/POST/PUT/DELETE /journal-settings...`

## Analyst / Referral / Reviews (`/api/analysts`)
- `POST /referral/track/:code` (public, increments click)
- `GET /referral/track/:code` (public, preview)
- `GET /suggested` (auth)
- `POST /select` (client)
- `POST /reviews` (client, verified)
- `GET /:adminId/reviews` (auth)

## Signals (`/api/signals`)
- `GET /active`
- `GET /completed`
- `GET /performance`
- `GET /overview`
- `POST /` (admin create)
- `PATCH /:id/close` (admin close)
- `POST /:id/proof` (admin proof upload)

## Market (`/api/market`)
- `GET /ticker`
- `GET /quotes`
- `GET /candles`
- `GET /bias` (scoped when authenticated)
- `GET /bias/history`
- `POST /bias` (admin)

## Journal (`/api/journal`, client)
- trade CRUD + summary + habits + feedback + AI analysis endpoints

## Notifications (`/api/notifications`)
- list/read/read-all

---

## 15) Real-Time Socket Events

## Client -> Server
- `sync_admin_room` (refresh assigned admin room after analyst selection)

## Server -> Client
- `new_admin_trade` (new signal)
- `trade_closed` (signal closed + performance)
- `market_bias_updated` (bias changed)
- `ticker_update` (market ticker)
- `force_logout` (account disabled/kicked)

---

## 16) Security / Business Rules (Important)

- `.env` is ignored and should never be committed.
- Owner has no public signup.
- Admin self-registration is disabled (owner creates admins).
- `verifyToken` performs live DB user check (disabled users blocked).
- Disabled admin is force-logged-out via socket and blocked on next API call.
- Admin data is scoped to assigned clients only.
- Client signals/bias are scoped to assigned admin only.
- Referral code index uses a partial unique index (safe for missing codes).

---

## 17) Troubleshooting

## 1. `E11000 duplicate key ... referralCode: null`
Cause: old non-sparse unique index on `referralCode`.
Fix: use partial unique index and remove null `referralCode` values (already handled in schema; clean DB index if old DB persists).

## 2. `401/500` during local dev right after edits
Cause: backend restart / auth token state / transient dev reload.
Fix: hard refresh browser, confirm backend is running (`/api/health`), and check server logs.

## 3. Socket connection refused
Cause: backend not running on port `5000`.
Fix: start server (`npm run dev` in `server`) and verify `CLIENT_URL`/CORS settings.

## 4. Disabled admin still trying to use app
Expected behavior: API returns `403 "You are not authorized"` and socket emits `force_logout`.

---

## 18) Notes / Future Improvements

- Add pagination/filtering in owner tables for large datasets.
- Add audit logs for owner actions (admin disable/transfer/commission changes).
- Add automated tests (API + UI).
- Move uploads to cloud storage (S3/Cloudinary) in production.
- Add production deployment configs (Docker/CI/CD).

---

## 19) Quick Start Summary

```bash
# 1) Backend
cd server
npm install
# configure .env
npm run seed:owner
npm run dev

# 2) Frontend
cd ../client
npm install
npm run dev
```

Open:
- App: `http://localhost:5173`
- Owner Login: `http://localhost:5173/owner-login`

