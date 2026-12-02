import { env } from "../config/env.js";
import { bookings } from "../config/db.js";
import {
  retrieveCheckoutSession,
  isSessionPaid,
} from "../services/stripe.js";
import {
  markBookingPaid,
  releaseUnpaidBooking,
} from "../lib/bookingLifecycle.js";

/**
 * Safety-net sweeper alongside Inngest's exact-TTL booking/created workflow.
 * Ensures stale unpaid bookings still expire even when running locally without Inngest CLI.
 */
export async function sweepExpiredSeats() {
  const cutoff = new Date(
    Date.now() - env.UNPAID_BOOKING_TTL_MINUTES * 60 * 1000
  );
  const snap = await bookings().where("isPaid", "==", false).get();
  const stale = snap.docs.filter((d) => {
    const t = d.data().createdAt?.toMillis?.() || 0;
    return t && t < cutoff.getTime();
  });

  let released = 0;
  for (const doc of stale) {
    const b = doc.data();
    if (b.stripeSessionId) {
      const session = await retrieveCheckoutSession(b.stripeSessionId).catch(
        () => null
      );
      if (isSessionPaid(session, b)) {
        await markBookingPaid({
          bookingId: doc.id,
          paymentIntentId: session.payment_intent || null,
        });
        continue;
      }
    }
    const res = await releaseUnpaidBooking(doc.id).catch(() => ({
      released: false,
    }));
    if (res.released) released++;
  }
  if (released) {
    console.log(`[cron] released ${released} expired booking(s)`);
  }
  return released;
}

export function startReleaseExpiredSeatsJob() {
  setInterval(() => {
    sweepExpiredSeats().catch((err) => console.error("[cron] error", err));
  }, 60 * 1000);
}
