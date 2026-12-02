import { db, bookings, shows, movies, waitlist } from "../config/db.js";
import { env } from "../config/env.js";
import {
  buildSeatBookedUpdate,
  buildSeatUnset,
  countAvailableSeats,
} from "./seats.js";
import { resolveShowTheater } from "./theaters.js";
import {
  generateTicketCode,
  generateTicketQrDataUrl,
  generateIcsCalendar,
} from "../services/tickets.js";
import {
  sendBookingConfirmationEmail,
  sendWaitlistAlertEmail,
  sendRefundConfirmationEmail,
} from "../services/email.js";
import { emitEvent } from "../inngest/client.js";

function toLocalDateKey(dt) {
  const d = dt?.toDate ? dt.toDate() : new Date(dt);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function runConfirmationEmail(bookingId) {
  const bSnap = await bookings().doc(bookingId).get();
  if (!bSnap.exists) return;
  const booking = { _id: bSnap.id, ...bSnap.data() };
  if (!booking.isPaid || booking.status === "refunded") return;

  const to = booking.user?.email;
  if (!to) return;

  const showSnap = await shows().doc(booking.show).get();
  const show = showSnap.exists
    ? {
        _id: showSnap.id,
        ...showSnap.data(),
        showDateTime: showSnap.data().showDateTime?.toDate
          ? showSnap.data().showDateTime.toDate()
          : showSnap.data().showDateTime,
      }
    : null;
  const movieSnap = show ? await movies().doc(show.movie).get() : null;
  const movie = movieSnap?.exists ? { _id: movieSnap.id, ...movieSnap.data() } : null;

  const qrDataUrl = booking.ticketCode
    ? await generateTicketQrDataUrl(booking.ticketCode)
    : null;
  const icsContent = show
    ? generateIcsCalendar({ booking, show, movie })
    : null;

  await sendBookingConfirmationEmail({
    to,
    name: booking.user?.name,
    booking,
    show,
    movie,
    qrDataUrl,
    icsContent,
  });
}

export async function runWaitlistNotification(showId) {
  const showSnap = await shows().doc(showId).get();
  if (!showSnap.exists) return { notified: 0 };
  const showData = showSnap.data();
  const showDateTime = showData.showDateTime?.toDate
    ? showData.showDateTime.toDate()
    : new Date(showData.showDateTime);
  if (showDateTime.getTime() <= Date.now()) return { notified: 0 };

  const availableCount = countAvailableSeats(showData.occupiedSeats);
  if (availableCount <= 0) return { notified: 0 };

  const wlSnap = await waitlist()
    .where("showId", "==", showId)
    .get();
  const waitingDocs = wlSnap.docs.filter((d) => d.data().status === "waiting");
  if (!waitingDocs.length) return { notified: 0 };

  const ordered = [...waitingDocs].sort((a, b) => {
    const ta = a.data().createdAt?.toMillis?.() || 0;
    const tb = b.data().createdAt?.toMillis?.() || 0;
    return ta - tb;
  });

  const movieSnap = await movies().doc(showData.movie).get();
  const movie = movieSnap.exists ? movieSnap.data() : null;
  const theater = resolveShowTheater(showData);
  const dateKey = toLocalDateKey(showDateTime);
  const bookingUrl = `${env.FRONTEND_URL}/movies/${showData.movie}/${dateKey}?showId=${encodeURIComponent(
    showId
  )}&theater=${encodeURIComponent(theater.theaterId)}`;

  let notified = 0;
  // Notify up to 3 waitlisted people per seat drop so seats get filled quickly
  for (const doc of ordered.slice(0, 3)) {
    const entry = doc.data();
    if (!entry.email) continue;
    await sendWaitlistAlertEmail({
      to: entry.email,
      name: entry.name,
      movie,
      show: { showDateTime, ...theater },
      availableCount,
      bookingUrl,
    });
    await doc.ref.update({
      status: "notified",
      notifiedAt: new Date(),
    });
    notified++;
  }
  return { notified };
}

export async function runRefundEmail(bookingId, refundId) {
  const bSnap = await bookings().doc(bookingId).get();
  if (!bSnap.exists) return;
  const booking = { _id: bSnap.id, ...bSnap.data() };
  if (!booking.user?.email) return;

  const showSnap = await shows().doc(booking.show).get();
  const movieSnap = showSnap.exists
    ? await movies().doc(showSnap.data().movie).get()
    : null;
  const movie = movieSnap?.exists ? movieSnap.data() : null;

  await sendRefundConfirmationEmail({
    to: booking.user.email,
    name: booking.user.name,
    booking,
    movie,
    refundId,
  });
}

/**
 * Idempotently marks a booking paid, issues a signed QR ticketCode,
 * converts held seats to booked, and emits booking/paid.
 */
export async function markBookingPaid({ bookingId, paymentIntentId = null }) {
  const bookingRef = bookings().doc(bookingId);
  let transitioned = false;
  let ticketCode = null;
  let showId = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    if (!snap.exists) return;
    const b = snap.data();
    showId = b.show;

    // Firestore transactions require all reads before any writes
    const showRef = shows().doc(b.show);
    const showSnap = await tx.get(showRef);

    if (b.isPaid) {
      ticketCode = b.ticketCode || generateTicketCode(bookingId, b.show);
      if (!b.ticketCode) {
        tx.update(bookingRef, { ticketCode });
      }
      return;
    }

    ticketCode = b.ticketCode || generateTicketCode(bookingId, b.show);
    const updateData = {
      isPaid: true,
      status: "paid",
      ticketCode,
      paidAt: new Date(),
    };
    if (paymentIntentId) updateData.stripePaymentIntentId = paymentIntentId;
    tx.update(bookingRef, updateData);

    if (showSnap.exists && (b.bookedSeats || []).length) {
      tx.update(showRef, buildSeatBookedUpdate(b.bookedSeats, b.user?.userId));
    }
    transitioned = true;
  });

  if (transitioned) {
    await emitEvent(
      "booking/paid",
      { bookingId, showId },
      () => runConfirmationEmail(bookingId)
    ).catch((err) => {
      console.warn(`[lifecycle] Post-payment email/event failed: ${err.message}`);
    });
  }

  return { transitioned, ticketCode };
}

/**
 * Atomically releases seats for an unpaid booking, deletes the booking doc,
 * and emits show/seats.released to alert the waitlist.
 */
export async function releaseUnpaidBooking(bookingId) {
  const bookingRef = bookings().doc(bookingId);
  let releasedShowId = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    if (!snap.exists) return;
    const b = snap.data();
    if (b.isPaid) return;

    const showRef = shows().doc(b.show);
    const showSnap = await tx.get(showRef);
    if (showSnap.exists) {
      const unset = buildSeatUnset(b.bookedSeats);
      if (Object.keys(unset).length) tx.update(showRef, unset);
    }
    tx.delete(bookingRef);
    releasedShowId = b.show;
  });

  if (releasedShowId) {
    await emitEvent(
      "show/seats.released",
      { showId: releasedShowId },
      () => runWaitlistNotification(releasedShowId)
    ).catch((err) => {
      console.warn(`[lifecycle] Waitlist notify failed: ${err.message}`);
    });
  }

  return { released: Boolean(releasedShowId), showId: releasedShowId };
}
