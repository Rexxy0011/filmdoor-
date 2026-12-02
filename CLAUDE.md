# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

FilmDoor is a global, automation-driven movie-ticket-booking web app split into:
- [client/](client/) — React 19 + Vite 7 + Tailwind CSS v4 frontend
- [server/](server/) — Express + Firebase Firestore + Clerk + TMDB + Stripe Checkout + Inngest + Resend backend

## Commands

Frontend (`client/`):
- `npm run dev` — start Vite dev server
- `npm run build` — production build
- `npm run preview` — preview the production build
- `npm run lint` — run ESLint across `client/`

Backend (`server/`):
- `npm run dev` — start Express server with `node --watch`
- `npm start` — start Express server
- Optional local Inngest dev server: `npx inngest-cli@latest dev -u http://localhost:5000/api/inngest`

## Environment

- [client/.env](client/.env) defines `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_URL`, and `VITE_CURRENCY` (e.g. `$`).
- [server/.env](server/.env) defines Firebase Admin credentials, Clerk keys, `TMDB_READ_TOKEN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CURRENCY`, `TICKET_SIGNING_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `FRONTEND_URL`, `PORT`, `UNPAID_BOOKING_TTL_MINUTES`, and `REFUND_CUTOFF_HOURS` (see [server/.env.example](server/.env.example)).

## Architecture

- **Payments**: Stripe Checkout (`server/src/services/stripe.js`) with signed webhooks (`/api/webhooks/stripe`) and automated self-service Stripe refunds (`POST /api/bookings/:bookingId/refund`, allowed >2h before showtime).
- **Real-Time Seats & Smart Picker**: Live SSE stream (`GET /api/shows/seats/:showId/stream`) backed by Firestore `onSnapshot`, structured seat holds (`held` vs `booked`), and client-side Smart "Best Seats" Auto-Picker ([seatPicker.js](client/src/lib/seatPicker.js)) avoiding 1-seat orphan gaps.
- **Digital QR Passes & Check-In**: HMAC-SHA256 signed QR ticket codes & RFC 5545 `.ics` calendar exports (`server/src/services/tickets.js`), rendered via `qrcode.react` in [MyBookings.jsx](client/src/pages/MyBookings.jsx), and validated at `/admin/check-in` ([CheckIn.jsx](client/src/pages/admin/CheckIn.jsx)) via `html5-qrcode`.
- **Event-Driven Automations**: Inngest workflows ([functions.js](server/src/inngest/functions.js)) + Resend emails ([email.js](server/src/services/email.js)) orchestrating booking confirmations (QR + `.ics`), 2-hour pre-show reminders, exact-TTL unpaid seat releases, refund receipts, and FIFO waitlist seat-drop alerts.
