import app from "./app.js";
import { env } from "./config/env.js";
import { connectDb } from "./config/db.js";
import { startReleaseExpiredSeatsJob } from "./jobs/releaseExpiredSeats.js";

if (!process.env.VERCEL) {
  await connectDb();
  startReleaseExpiredSeatsJob();
  app.listen(env.PORT, () =>
    console.log(`[server] listening on :${env.PORT}`)
  );
}

export default app;
