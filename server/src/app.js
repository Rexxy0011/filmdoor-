import express from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { serve } from "inngest/express";
import { env } from "./config/env.js";
import { showsRouter } from "./routes/shows.js";
import { bookingsRouter } from "./routes/bookings.js";
import { favoritesRouter } from "./routes/favorites.js";
import { adminRouter } from "./routes/admin.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { aiRouter } from "./routes/ai.js";
import { inngest } from "./inngest/client.js";
import { functions as inngestFunctions } from "./inngest/functions.js";
import { sweepExpiredSeats } from "./jobs/releaseExpiredSeats.js";

export const app = express();

// Allow single URL or comma-separated list (e.g. production URL + localhost)
const allowedOrigins = env.FRONTEND_URLS;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/$/, "");
      if (allowedOrigins.includes(clean)) return callback(null, true);
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

// Stripe webhooks must receive the raw Buffer body for signature verification
app.use(
  "/api/webhooks",
  express.raw({ type: "application/json" }),
  webhooksRouter
);

app.use(express.json());

// Inngest event-driven automation endpoint
app.use(
  "/api/inngest",
  serve({
    client: inngest,
    functions: inngestFunctions,
    signingKey: env.INNGEST_SIGNING_KEY || undefined,
  })
);

app.get("/", (_req, res) => res.json({ service: "filmdoor-api", ok: true }));
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Optional Vercel Cron / external trigger to expire stale unpaid seat holds
app.get("/api/cron/release-expired-seats", async (req, res, next) => {
  try {
    if (
      process.env.CRON_SECRET &&
      req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`
    ) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const released = await sweepExpiredSeats();
    res.json({ ok: true, released });
  } catch (e) {
    next(e);
  }
});

app.use(clerkMiddleware());

app.use("/api/shows", showsRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/favorites", favoritesRouter);
app.use("/api/admin", adminRouter);
app.use("/api/ai", aiRouter);

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || "Internal error" });
});

export default app;
