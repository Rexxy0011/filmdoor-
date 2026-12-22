import "dotenv/config";

const required = [
  "FIREBASE_PROJECT_ID",
  "FIREBASE_CLIENT_EMAIL",
  "FIREBASE_PRIVATE_KEY",
  "CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "TMDB_READ_TOKEN",
  "FRONTEND_URL",
];

const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  throw new Error(`Missing env vars: ${missing.join(", ")}`);
}

if (!process.env.STRIPE_SECRET_KEY) {
  console.warn(
    "[env] STRIPE_SECRET_KEY not set. Stripe checkout/refunds will fail until configured in server/.env"
  );
}

const frontendUrls = process.env.FRONTEND_URL.split(",")
  .map((u) => u.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  FRONTEND_URL: frontendUrls[0],
  FRONTEND_URLS: frontendUrls,
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
  FIREBASE_CLIENT_EMAIL: process.env.FIREBASE_CLIENT_EMAIL,
  FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY.replace(/^"|"$/g, "").replace(/\\n/g, "\n"),
  CLERK_PUBLISHABLE_KEY: process.env.CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
  TMDB_READ_TOKEN: process.env.TMDB_READ_TOKEN,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
  STRIPE_CURRENCY: (process.env.STRIPE_CURRENCY || "usd").toLowerCase(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
  TICKET_SIGNING_SECRET:
    process.env.TICKET_SIGNING_SECRET || process.env.CLERK_SECRET_KEY,
  RESEND_API_KEY: process.env.RESEND_API_KEY || "",
  EMAIL_FROM: process.env.EMAIL_FROM || "FilmDoor <tickets@filmdoor.app>",
  INNGEST_EVENT_KEY: process.env.INNGEST_EVENT_KEY || "",
  INNGEST_SIGNING_KEY: process.env.INNGEST_SIGNING_KEY || "",
  UNPAID_BOOKING_TTL_MINUTES:
    Number(process.env.UNPAID_BOOKING_TTL_MINUTES) || 15,
  REFUND_CUTOFF_HOURS: Number(process.env.REFUND_CUTOFF_HOURS) || 2,
  ENABLE_DEMO_ADMIN: process.env.ENABLE_DEMO_ADMIN === "true",
  DEMO_ADMIN_EMAIL:
    process.env.DEMO_ADMIN_EMAIL || "demo-admin@filmdoor.app",
  DEMO_ADMIN_JWT_SECRET:
    process.env.DEMO_ADMIN_JWT_SECRET ||
    process.env.TICKET_SIGNING_SECRET ||
    process.env.CLERK_SECRET_KEY,
  DEMO_ADMIN_TTL_SECONDS: Number(process.env.DEMO_ADMIN_TTL_SECONDS) || 7200,
};
