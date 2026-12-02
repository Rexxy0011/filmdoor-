import { inngest } from "./client.js";
import { env } from "../config/env.js";
import { bookings, shows, movies } from "../config/db.js";
import {
  retrieveCheckoutSession,
  isSessionPaid,
} from "../services/stripe.js";
import { sendShowReminderEmail } from "../services/email.js";
import {
  markBookingPaid,
  releaseUnpaidBooking,
  runConfirmationEmail,
  runWaitlistNotification,
  runRefundEmail,
} from "../lib/bookingLifecycle.js";

export const onBookingPaid = inngest.createFunction(
  { id: "filmdoor-booking-paid", triggers: { event: "booking/paid" } },
  async ({ event, step }) => {
    const { bookingId } = event.data;

    await step.run("send-confirmation-email", async () => {
      await runConfirmationEmail(bookingId);
    });

    const reminderInfo = await step.run("compute-reminder-time", async () => {
      const bSnap = await bookings().doc(bookingId).get();
      if (!bSnap.exists) return null;
      const b = bSnap.data();
      const sSnap = await shows().doc(b.show).get();
      if (!sSnap.exists) return null;
      const dt = sSnap.data().showDateTime?.toDate
        ? sSnap.data().showDateTime.toDate()
        : new Date(sSnap.data().showDateTime);
      const remindAt = new Date(dt.getTime() - 2 * 60 * 60 * 1000);
      return {
        remindAtIso: remindAt.toISOString(),
        shouldSchedule: remindAt.getTime() > Date.now(),
      };
    });

    if (reminderInfo?.shouldSchedule) {
      await step.sleepUntil("wait-until-2h-before-show", reminderInfo.remindAtIso);

      await step.run("send-show-reminder", async () => {
        const bSnap = await bookings().doc(bookingId).get();
        if (!bSnap.exists) return;
        const booking = { _id: bSnap.id, ...bSnap.data() };
        if (!booking.isPaid || booking.status === "refunded") return;
        if (!booking.user?.email) return;

        const sSnap = await shows().doc(booking.show).get();
        if (!sSnap.exists) return;
        const show = {
          _id: sSnap.id,
          ...sSnap.data(),
          showDateTime: sSnap.data().showDateTime?.toDate
            ? sSnap.data().showDateTime.toDate()
            : sSnap.data().showDateTime,
        };
        const mSnap = await movies().doc(show.movie).get();
        const movie = mSnap.exists ? mSnap.data() : null;

        await sendShowReminderEmail({
          to: booking.user.email,
          name: booking.user.name,
          booking,
          show,
          movie,
        });
      });
    }
  }
);

export const onBookingCreated = inngest.createFunction(
  {
    id: "filmdoor-booking-created-ttl",
    triggers: { event: "booking/created" },
  },
  async ({ event, step }) => {
    const { bookingId } = event.data;

    await step.sleep(
      "wait-seat-hold-ttl",
      `${env.UNPAID_BOOKING_TTL_MINUTES}m`
    );

    await step.run("expire-unpaid-booking", async () => {
      const snap = await bookings().doc(bookingId).get();
      if (!snap.exists) return;
      const b = snap.data();
      if (b.isPaid) return;

      if (b.stripeSessionId) {
        const session = await retrieveCheckoutSession(b.stripeSessionId).catch(
          () => null
        );
        if (isSessionPaid(session, b)) {
          await markBookingPaid({
            bookingId,
            paymentIntentId: session.payment_intent || null,
          });
          return;
        }
      }

      await releaseUnpaidBooking(bookingId);
    });
  }
);

export const onSeatsReleased = inngest.createFunction(
  {
    id: "filmdoor-waitlist-notify",
    triggers: { event: "show/seats.released" },
  },
  async ({ event, step }) => {
    const { showId } = event.data;
    return step.run("notify-waitlist", () => runWaitlistNotification(showId));
  }
);

export const onBookingRefunded = inngest.createFunction(
  {
    id: "filmdoor-booking-refunded",
    triggers: { event: "booking/refunded" },
  },
  async ({ event, step }) => {
    const { bookingId, refundId } = event.data;
    return step.run("send-refund-email", () =>
      runRefundEmail(bookingId, refundId)
    );
  }
);

export const functions = [
  onBookingPaid,
  onBookingCreated,
  onSeatsReleased,
  onBookingRefunded,
];
