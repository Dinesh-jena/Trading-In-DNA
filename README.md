# Trading in DNA

A responsive **login / register** page for a trading journal app, built with the **MERN** stack (MongoDB, Express, React, Node.js) and styled with **Tailwind CSS** in a black-and-white theme.

## Features
- Login and register in a single, polished UI (branded for **Trading in DNA**)
- Responsive layout (mobile → desktop)
- Black & white editorial theme with subtle motion
- Password hashing with `bcryptjs`
- JWT authentication (`/api/auth/login`, `/api/auth/register`, `/api/auth/me`)
- Client-side + server-side validation
- Session persistence via `localStorage`

## Project structure
```
.
├── client/   # React + Vite + Tailwind
└── server/   # Express + MongoDB + JWT API
```

## Prerequisites
- Node.js 18+
- MongoDB running locally (or a MongoDB Atlas URI)

## Setup

### 1) Server
```bash
cd server
npm install
copy .env.example .env   # Windows (or: cp .env.example .env)
npm run dev
```
The API runs on `http://localhost:5000`.

`.env` values:
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/trading_in_dna
JWT_SECRET=change_this_to_a_long_random_secret
CLIENT_URL=http://localhost:5173
```

### 2) Client
In a new terminal:
```bash
cd client
npm install
npm run dev
```
The app runs on `http://localhost:5173`.

> The Vite dev server proxies `/api` to `http://localhost:5000`, so the client and server work together out of the box.

## API endpoints
- `POST /api/auth/register` — `{ name, email, password }` → `{ token, user }`
- `POST /api/auth/login` — `{ email, password }` → `{ token, user }`
- `GET /api/auth/me` — `Authorization: Bearer <token>` → `{ user }`
- `GET /api/health` — health check

## Production build
```bash
cd client
npm run build
npm run preview
```

## Notes
- Change `JWT_SECRET` before deploying.
- For a real product, consider httpOnly cookies, refresh tokens, rate limiting, and email verification.
