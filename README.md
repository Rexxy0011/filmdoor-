# FilmDoor

Full-stack cinema ticket booking app built with React, Vite, Express, Firebase Firestore, Clerk, TMDB, Stripe, Resend, Inngest, and Google Gemini.

## Features
- Dynamic spotlight hero carousel and 15 now-showing movies + trailers from TMDB
- Live seat map synced via Firestore real-time snapshots (SSE + polling fallback)
- Best Seats auto-picker that avoids single-seat orphan gaps
- Quick Find natural-language showtime matcher powered by Google Gemini
- Stripe Checkout (GBP), signed webhooks, and self-service refunds (>2h before showtime)
- Signed QR digital passes, `.ics` calendar invites, and admin door check-in scanner
- Automated booking confirmations, 2-hour reminders, and waitlist alerts via Inngest + Resend
- Server-enforced Read-Only Demo Admin mode for safe portfolio previews

## Live Demo Access
Reviewers and hiring managers can explore the full Admin Portal (dashboard metrics, active shows, bookings list, and door check-in views) without needing credentials:

1. Open `/admin/login` (or click **Admin Portal** in the site footer).
2. Click **Try Demo Admin (Read-Only)** for 1-click access.

Demo Admin sessions use a short-lived server-signed token (`isDemo: true`, gated by `ENABLE_DEMO_ADMIN=true`) and are strictly read-only at the API layer. All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) return `403 DEMO_READ_ONLY`, keeping live data and payment endpoints untouched.

## Local Setup

### Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm run seed
npm run dev
```

### Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
