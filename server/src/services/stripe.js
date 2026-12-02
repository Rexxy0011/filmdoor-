import Stripe from "stripe";
import { env } from "../config/env.js";

let stripeClient = null;

function getStripe() {
  if (!env.STRIPE_SECRET_KEY) {
    throw Object.assign(
      new Error("Stripe is not configured. Set STRIPE_SECRET_KEY in server/.env."),
      { status: 503 }
    );
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

export async function createCheckoutSession({
  booking,
  email,
  movie,
  showDateTime,
}) {
  const stripe = getStripe();
  const seatCount = booking.bookedSeats.length;
  const unitAmount = Math.round((booking.amount / seatCount) * 100);
  // Stripe requires Checkout Session expires_at to be at least 30 minutes from now
  const expiresMinutes = Math.max(30, env.UNPAID_BOOKING_TTL_MINUTES);
  const expiresAt = Math.floor(Date.now() / 1000) + expiresMinutes * 60;

  const formattedDate = showDateTime
    ? new Date(showDateTime).toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  const images = movie?.poster_path?.startsWith("https://")
    ? [movie.poster_path]
    : undefined;

  return stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: email,
    expires_at: expiresAt,
    line_items: [
      {
        quantity: seatCount,
        price_data: {
          currency: env.STRIPE_CURRENCY,
          unit_amount: unitAmount,
          product_data: {
            name: movie?.title ? `${movie.title} (Movie Ticket)` : "Movie Ticket",
            description: `Seats: ${booking.bookedSeats.join(", ")}${
              formattedDate ? ` • ${formattedDate}` : ""
            }`,
            images,
          },
        },
      },
    ],
    metadata: {
      bookingId: String(booking._id),
      showId: String(booking.show),
      movieTitle: movie?.title || "",
      seats: booking.bookedSeats.join(", "),
    },
    success_url: `${env.FRONTEND_URL}/loading/my-bookings?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.FRONTEND_URL}/my-bookings?cancelled=1`,
  });
}

export async function retrieveCheckoutSession(sessionId) {
  const stripe = getStripe();
  return stripe.checkout.sessions.retrieve(sessionId);
}

export async function refundPaymentIntent(paymentIntentId) {
  const stripe = getStripe();
  return stripe.refunds.create({
    payment_intent: paymentIntentId,
    reason: "requested_by_customer",
  });
}

export function constructWebhookEvent(rawBody, signature) {
  const stripe = getStripe();
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw Object.assign(
      new Error("STRIPE_WEBHOOK_SECRET is not configured"),
      { status: 500 }
    );
  }
  return stripe.webhooks.constructEvent(
    rawBody,
    signature,
    env.STRIPE_WEBHOOK_SECRET
  );
}

export function isSessionPaid(session, booking) {
  if (!session || session.payment_status !== "paid") return false;
  const expectedAmount = Math.round(Number(booking.amount) * 100);
  if (
    typeof session.amount_total === "number" &&
    session.amount_total < expectedAmount
  ) {
    return false;
  }
  if (
    session.currency &&
    session.currency.toLowerCase() !== env.STRIPE_CURRENCY.toLowerCase()
  ) {
    return false;
  }
  return true;
}
