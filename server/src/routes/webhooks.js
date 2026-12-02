import { Router } from "express";
import { bookings } from "../config/db.js";
import {
  constructWebhookEvent,
  isSessionPaid,
} from "../services/stripe.js";
import {
  markBookingPaid,
  releaseUnpaidBooking,
} from "../lib/bookingLifecycle.js";

export const webhooksRouter = Router();

webhooksRouter.post("/stripe", async (req, res, next) => {
  try {
    const sig = req.headers["stripe-signature"];
    let event;
    try {
      event = constructWebhookEvent(req.body, sig);
    } catch (err) {
      return res.status(400).json({ error: `Webhook signature error: ${err.message}` });
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const bookingId = session.metadata?.bookingId;
      if (bookingId) {
        const doc = await bookings().doc(bookingId).get();
        if (doc.exists && isSessionPaid(session, doc.data())) {
          await markBookingPaid({
            bookingId,
            paymentIntentId: session.payment_intent || null,
          });
        }
      }
    } else if (event.type === "checkout.session.expired") {
      const session = event.data.object;
      const bookingId = session.metadata?.bookingId;
      if (bookingId) {
        await releaseUnpaidBooking(bookingId);
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object;
      if (charge.payment_intent) {
        const snap = await bookings()
          .where("stripePaymentIntentId", "==", charge.payment_intent)
          .limit(1)
          .get();
        if (!snap.empty) {
          const doc = snap.docs[0];
          if (doc.data().status !== "refunded") {
            await doc.ref.update({
              status: "refunded",
              refundedAt: new Date(),
            });
          }
        }
      }
    }

    res.json({ received: true });
  } catch (e) {
    next(e);
  }
});
