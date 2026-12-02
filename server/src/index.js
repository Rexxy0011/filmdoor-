import express from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { serve } from "inngest/express";
import { env } from "./config/env.js";
import { connectDb } from "./config/db.js";
import { showsRouter } from "./routes/shows.js";
import { bookingsRouter } from "./routes/bookings.js";
import { favoritesRouter } from "./routes/favorites.js";
import { adminRouter } from "./routes/admin.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { aiRouter } from "./routes/ai.js";
import { inngest } from "./inngest/client.js";
import { functions as inngestFunctions } from "./inngest/functions.js";
import { startReleaseExpiredSeatsJob } from "./jobs/releaseExpiredSeats.js";

const app = express();

app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));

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

app.use(clerkMiddleware());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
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

await connectDb();
startReleaseExpiredSeatsJob();
app.listen(env.PORT, () =>
  console.log(`[server] listening on :${env.PORT}`)
);
