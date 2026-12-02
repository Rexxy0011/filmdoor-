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
