import Stripe from "stripe";
import { env } from "../config/env.js";
import { getSeatTier, getSeatPrice } from "../lib/seats.js";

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
  basePrice,
  email,
  movie,
  showDateTime,
  theater,
}) {
  const stripe = getStripe();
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

  const venueSuffix = theater?.theaterName
    ? ` • ${theater.theaterName}${theater.screen ? ` (${theater.screen})` : ""}`
    : "";

  const images = movie?.poster_path?.startsWith("https://")
    ? [movie.poster_path]
    : undefined;

  // Group seats by pricing tier so Stripe Checkout itemizes Front Saver / Standard / VIP cleanly
  const grouped = new Map();
  if (basePrice != null) {
    for (const s of booking.bookedSeats) {
      const tier = getSeatTier(s);
      const price = getSeatPrice(s, basePrice);
      if (!grouped.has(tier.key)) {
        grouped.set(tier.key, { tier, price, seats: [] });
      }
      grouped.get(tier.key).seats.push(s);
    }
  }

  const line_items =
    grouped.size > 0
      ? [...grouped.values()].map(({ tier, price, seats }) => ({
          quantity: seats.length,
          price_data: {
            currency: env.STRIPE_CURRENCY,
            unit_amount: Math.round(price * 100),
            product_data: {
              name: movie?.title
                ? `${movie.title} (${tier.label})`
                : `Movie Ticket (${tier.label})`,
              description: `Seats: ${seats.join(", ")}${
                formattedDate ? ` • ${formattedDate}` : ""
              }${venueSuffix}`,
              images,
            },
          },
        }))
      : [
          {
            quantity: booking.bookedSeats.length,
            price_data: {
              currency: env.STRIPE_CURRENCY,
              unit_amount: Math.round(
                (booking.amount / booking.bookedSeats.length) * 100
              ),
              product_data: {
                name: movie?.title
                  ? `${movie.title} (Movie Ticket)`
                  : "Movie Ticket",
                description: `Seats: ${booking.bookedSeats.join(", ")}${
                  formattedDate ? ` • ${formattedDate}` : ""
                }${venueSuffix}`,
                images,
              },
            },
          },
        ];

  return stripe.checkout.sessions.create({
    mode: "payment",
    locale: "en-GB",
    customer_email: email,
    expires_at: expiresAt,
    line_items,
    metadata: {
      bookingId: String(booking._id),
      showId: String(booking.show),
      movieTitle: movie?.title || "",
      theaterName: theater?.theaterName || "",
      screen: theater?.screen || "",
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
