import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { requireAuth } from "../middleware/requireAuth.js";
import { blockDemoMutations } from "../middleware/blockDemoMutations.js";
import { env } from "../config/env.js";
import {
  db,
  bookings,
  shows,
  movies,
  FieldValue,
} from "../config/db.js";
import {
  createCheckoutSession,
  retrieveCheckoutSession,
  refundPaymentIntent,
  isSessionPaid,
} from "../services/stripe.js";
import { generateIcsCalendar } from "../services/tickets.js";
import {
  SEAT_REGEX,
  buildSeatHoldUpdate,
  buildSeatUnset,
  calculateSeatsTotal,
} from "../lib/seats.js";
import { resolveShowTheater } from "../lib/theaters.js";
import {
  markBookingPaid,
  releaseUnpaidBooking,
  runRefundEmail,
  runWaitlistNotification,
} from "../lib/bookingLifecycle.js";
import { emitEvent } from "../inngest/client.js";

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth);
bookingsRouter.use(blockDemoMutations);

function toDate(v) {
  return v?.toDate ? v.toDate() : new Date(v);
}

bookingsRouter.post("/", async (req, res, next) => {
  try {
    const { showId, selectedSeats } = req.body || {};
    if (!showId || !Array.isArray(selectedSeats) || selectedSeats.length === 0) {
      return res.status(400).json({ error: "showId and selectedSeats required" });
    }

    const uniqueSeats = [
      ...new Set(selectedSeats.map((s) => String(s).trim().toUpperCase())),
    ];
    if (uniqueSeats.length !== selectedSeats.length) {
      return res.status(400).json({ error: "Duplicate seats are not allowed" });
    }
    if (uniqueSeats.length > 5) {
      return res.status(400).json({ error: "Max 5 seats" });
    }
    if (!uniqueSeats.every((s) => SEAT_REGEX.test(s))) {
      return res.status(400).json({ error: "Invalid seat selection" });
    }

    const user = await clerkClient.users.getUser(req.userId);
    const email = user.emailAddresses?.[0]?.emailAddress;
    if (!email) {
      return res.status(400).json({ error: "Email required on Clerk account" });
    }
    const name =
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username ||
      email;

    const holdExpiresAt =
      Date.now() + env.UNPAID_BOOKING_TTL_MINUTES * 60 * 1000;

    let showData;
    try {
      showData = await db.runTransaction(async (tx) => {
        const showRef = shows().doc(showId);
        const snap = await tx.get(showRef);
        if (!snap.exists) {
          throw Object.assign(new Error("Show not found"), { status: 404 });
        }
        const data = snap.data();
        const showDt = toDate(data.showDateTime);
        if (isNaN(showDt.getTime()) || showDt.getTime() <= Date.now()) {
          throw Object.assign(new Error("Show has already started"), {
            status: 400,
          });
        }
        const occupied = data.occupiedSeats || {};
        for (const s of uniqueSeats) {
          if (occupied[s]) {
            throw Object.assign(new Error("One or more seats already taken"), {
              status: 409,
            });
          }
        }
        tx.update(
          showRef,
          buildSeatHoldUpdate(uniqueSeats, {
            userId: req.userId,
            expiresAt: holdExpiresAt,
          })
        );
        return data;
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }

    const amount = calculateSeatsTotal(uniqueSeats, showData.showPrice);
    const bookingRef = bookings().doc();
    const bookingId = bookingRef.id;
    const bookingPayload = {
      user: { userId: req.userId, name, email },
      show: showId,
      amount,
      bookedSeats: uniqueSeats,
      isPaid: false,
      status: "pending",
      holdExpiresAt,
      stripeSessionId: null,
      stripePaymentIntentId: null,
      paymentUrl: null,
      ticketCode: null,
      checkedInAt: null,
      createdAt: FieldValue.serverTimestamp(),
    };

    try {
      const movieSnap = await movies().doc(showData.movie).get();
      const movie = movieSnap.exists ? movieSnap.data() : null;
      const session = await createCheckoutSession({
        booking: {
          _id: bookingId,
          show: showId,
          amount,
          bookedSeats: uniqueSeats,
        },
        basePrice: showData.showPrice,
        email,
        movie,
        showDateTime: toDate(showData.showDateTime),
        theater: resolveShowTheater(showData),
      });
      bookingPayload.stripeSessionId = session.id;
      bookingPayload.paymentUrl = session.url;
      await bookingRef.set(bookingPayload);

      // Schedule durable TTL expiration via Inngest (safety sweeper also covers local dev)
      await emitEvent("booking/created", { bookingId, showId }).catch((err) => {
        console.warn(`[booking] Inngest TTL emit failed: ${err.message}`);
      });

      return res.json({ url: session.url, bookingId, holdExpiresAt });
    } catch (err) {
      await shows().doc(showId).update(buildSeatUnset(uniqueSeats)).catch(() => {});
      throw err;
    }
  } catch (e) {
    next(e);
  }
});

bookingsRouter.post("/:bookingId/pay", async (req, res, next) => {
  try {
    const ref = bookings().doc(req.params.bookingId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Booking not found" });
    }
    const b = snap.data();
    if (b.user?.userId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (b.isPaid) {
      return res.json({ paid: true });
    }

    if (b.stripeSessionId) {
      const existing = await retrieveCheckoutSession(b.stripeSessionId).catch(
        () => null
      );
      if (isSessionPaid(existing, b)) {
        await markBookingPaid({
          bookingId: snap.id,
          paymentIntentId: existing.payment_intent || null,
        });
        return res.json({ paid: true });
      }
      if (existing?.status === "open" && existing.url) {
        return res.json({ url: existing.url });
      }
    }

    const showSnap = await shows().doc(b.show).get();
    if (!showSnap.exists) {
      return res.status(404).json({ error: "Show no longer exists" });
    }
    const showData = showSnap.data();
    const showDt = toDate(showData.showDateTime);
    if (isNaN(showDt.getTime()) || showDt.getTime() <= Date.now()) {
      return res.status(400).json({ error: "Show has already started" });
    }

    const user = await clerkClient.users.getUser(req.userId);
    const email = b.user?.email || user.emailAddresses?.[0]?.emailAddress;
    if (!email) {
      return res.status(400).json({ error: "Email required on Clerk account" });
    }

    const movieSnap = await movies().doc(showData.movie).get();
    const movie = movieSnap.exists ? movieSnap.data() : null;
    const session = await createCheckoutSession({
      booking: {
        _id: snap.id,
        show: b.show,
        amount: b.amount,
        bookedSeats: b.bookedSeats,
      },
      basePrice: showData.showPrice,
      email,
      movie,
      showDateTime: showDt,
      theater: resolveShowTheater(showData),
    });

    await ref.update({
      stripeSessionId: session.id,
      paymentUrl: session.url,
    });
    res.json({ url: session.url });
  } catch (e) {
    next(e);
  }
});

bookingsRouter.post("/:bookingId/refund", async (req, res, next) => {
  try {
    const bookingRef = bookings().doc(req.params.bookingId);
    const snap = await bookingRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Booking not found" });
    }
    const b = snap.data();
    if (b.user?.userId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (!b.isPaid) {
      return res.status(400).json({ error: "Booking is not paid" });
    }
    if (b.status === "refunded") {
      return res.status(400).json({ error: "Booking is already refunded" });
    }
    if (b.checkedInAt) {
      return res
        .status(400)
        .json({ error: "Cannot refund a ticket that has already been scanned" });
    }

    const showSnap = await shows().doc(b.show).get();
    if (showSnap.exists) {
      const showDt = toDate(showSnap.data().showDateTime);
      const cutoffMs = env.REFUND_CUTOFF_HOURS * 60 * 60 * 1000;
      if (showDt.getTime() - Date.now() < cutoffMs) {
        return res.status(400).json({
          error: `Refunds are only available at least ${env.REFUND_CUTOFF_HOURS} hours before showtime`,
        });
      }
    }

    let paymentIntentId = b.stripePaymentIntentId;
    if (!paymentIntentId && b.stripeSessionId) {
      const session = await retrieveCheckoutSession(b.stripeSessionId);
      paymentIntentId = session.payment_intent;
    }
    if (!paymentIntentId) {
      return res
        .status(400)
        .json({ error: "No Stripe payment intent found for this booking" });
    }

    const refund = await refundPaymentIntent(paymentIntentId);

    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(bookingRef);
      if (!fresh.exists) return;
      const data = fresh.data();
      const showRef = shows().doc(data.show);
      const sSnap = await tx.get(showRef);

      tx.update(bookingRef, {
        status: "refunded",
        refundId: refund.id,
        refundedAt: new Date(),
      });
      if (sSnap.exists) {
        const unset = buildSeatUnset(data.bookedSeats);
        if (Object.keys(unset).length) tx.update(showRef, unset);
      }
    });

    await emitEvent(
      "booking/refunded",
      { bookingId: snap.id, refundId: refund.id },
      () => runRefundEmail(snap.id, refund.id)
    ).catch((err) => {
      console.warn(`[refund] Refund email failed: ${err.message}`);
    });
    await emitEvent(
      "show/seats.released",
      { showId: b.show },
      () => runWaitlistNotification(b.show)
    ).catch((err) => {
      console.warn(`[refund] Waitlist notify failed: ${err.message}`);
    });

    res.json({ refunded: true, refundId: refund.id });
  } catch (e) {
    next(e);
  }
});

bookingsRouter.delete("/:bookingId", async (req, res, next) => {
  try {
    const bookingRef = bookings().doc(req.params.bookingId);
    const snap = await bookingRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Booking not found" });
    }
    const b = snap.data();
    if (b.user?.userId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (b.isPaid) {
      return res.status(400).json({ error: "Use refund for paid bookings" });
    }

    if (b.stripeSessionId) {
      const existing = await retrieveCheckoutSession(b.stripeSessionId).catch(
        () => null
      );
      if (isSessionPaid(existing, b)) {
        await markBookingPaid({
          bookingId: snap.id,
          paymentIntentId: existing.payment_intent || null,
        });
        return res
          .status(409)
          .json({ error: "Payment already completed for this booking" });
      }
    }

    await releaseUnpaidBooking(snap.id);
    res.json({ cancelled: true });
  } catch (e) {
    next(e);
  }
});

bookingsRouter.get("/verify/:sessionId", async (req, res, next) => {
  try {
    const snap = await bookings()
      .where("stripeSessionId", "==", req.params.sessionId)
      .limit(1)
      .get();
    if (snap.empty) return res.status(404).json({ error: "Booking not found" });
    const doc = snap.docs[0];
    const b = doc.data();
    if (b.user?.userId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (b.isPaid) {
      return res.json({ paid: true, ticketCode: b.ticketCode });
    }

    const session = await retrieveCheckoutSession(req.params.sessionId);
    if (isSessionPaid(session, b)) {
      const { ticketCode } = await markBookingPaid({
        bookingId: doc.id,
        paymentIntentId: session.payment_intent || null,
      });
      return res.json({ paid: true, ticketCode });
    }
    res.json({ paid: false, status: session.payment_status });
  } catch (e) {
    next(e);
  }
});

bookingsRouter.get("/:bookingId/calendar.ics", async (req, res, next) => {
  try {
    const snap = await bookings().doc(req.params.bookingId).get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Booking not found" });
    }
    const b = snap.data();
    if (b.user?.userId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (!b.isPaid || b.status === "refunded") {
      return res.status(400).json({ error: "Calendar export requires a paid ticket" });
    }
    const showSnap = await shows().doc(b.show).get();
    if (!showSnap.exists) {
      return res.status(404).json({ error: "Show not found" });
    }
    const show = { _id: showSnap.id, ...showSnap.data() };
    const movieSnap = await movies().doc(show.movie).get();
    const movie = movieSnap.exists ? movieSnap.data() : null;

    const ics = generateIcsCalendar({
      booking: { _id: snap.id, ...b },
      show,
      movie,
    });

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="filmdoor-${snap.id}.ics"`
    );
    res.send(ics);
  } catch (e) {
    next(e);
  }
});

bookingsRouter.get("/my", async (req, res, next) => {
  try {
    const snap = await bookings()
      .where("user.userId", "==", req.userId)
      .get();
    const docs = [...snap.docs].sort((a, b) => {
      const ta = a.data().createdAt?.toMillis?.() || 0;
      const tb = b.data().createdAt?.toMillis?.() || 0;
      return tb - ta;
    });

    const showIds = [...new Set(docs.map((d) => d.data().show))];
    const showSnaps = await Promise.all(
      showIds.map((id) => shows().doc(id).get())
    );
    const showById = Object.fromEntries(
      showSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );
    const movieIds = [
      ...new Set(Object.values(showById).map((s) => s.movie)),
    ];
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const movieById = Object.fromEntries(
      movieSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );

    const result = docs.map((d) => {
      const b = d.data();
      const s = showById[b.show];
      const movie = s ? movieById[s.movie] : null;
      return {
        _id: d.id,
        ...b,
        checkedInAt: b.checkedInAt?.toDate
          ? b.checkedInAt.toDate()
          : b.checkedInAt || null,
        show: s
          ? {
              _id: b.show,
              ...s,
              ...resolveShowTheater(s),
              movie,
              showDateTime: s.showDateTime.toDate
                ? s.showDateTime.toDate()
                : s.showDateTime,
            }
          : null,
      };
    });

    res.json({ bookings: result });
  } catch (e) {
    next(e);
  }
});
