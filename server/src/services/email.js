import { Resend } from "resend";
import { env } from "../config/env.js";
import { resolveShowTheater } from "../lib/theaters.js";

let resendClient = null;
function getResend() {
  if (!env.RESEND_API_KEY) return null;
  if (!resendClient) resendClient = new Resend(env.RESEND_API_KEY);
  return resendClient;
}

async function sendEmail({ to, subject, html, attachments }) {
  const resend = getResend();
  if (!resend) {
    console.log(
      `[email:dev-preview] To: ${to} | Subject: ${subject}${
        attachments?.length ? ` | Attachments: ${attachments.length}` : ""
      }`
    );
    return { preview: true };
  }
  const { data, error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject,
    html,
    attachments,
  });
  if (error) {
    throw new Error(error.message || "Resend email failed");
  }
  return data;
}

function formatShowTime(dt) {
  return new Date(dt).toLocaleString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export async function sendBookingConfirmationEmail({
  to,
  name,
  booking,
  show,
  movie,
  qrDataUrl,
  icsContent,
}) {
  const seats = (booking.bookedSeats || []).join(", ");
  const showTime = formatShowTime(show?.showDateTime);
  const theater = resolveShowTheater(show || {});
  const title = movie?.title || "Your Movie";
  const passUrl = `${env.FRONTEND_URL}/my-bookings`;

  const attachments = [];
  if (icsContent) {
    attachments.push({
      filename: `filmdoor-${booking._id}.ics`,
      content: Buffer.from(icsContent, "utf8"),
    });
  }

  return sendEmail({
    to,
    subject: `Your FilmDoor Ticket: ${title} (${seats})`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#09090B;color:#ffffff;padding:28px;border-radius:12px;">
        <h2 style="color:#F84565;margin-top:0;">Booking Confirmed</h2>
        <p>Hi ${name || "there"}, your seats for <strong>${title}</strong> are confirmed!</p>
        <div style="background:#18181B;padding:16px;border-radius:8px;margin:16px 0;">
          <p style="margin:6px 0;"><strong>Cinema:</strong> ${theater.theaterName} (${theater.screen})</p>
          <p style="margin:6px 0;color:#a1a1aa;font-size:13px;">${theater.theaterAddress}</p>
          <p style="margin:6px 0;"><strong>Showtime:</strong> ${showTime}</p>
          <p style="margin:6px 0;"><strong>Seats:</strong> ${seats}</p>
          <p style="margin:6px 0;"><strong>Ticket Code:</strong> <code>${booking.ticketCode}</code></p>
        </div>
        ${
          qrDataUrl
            ? `<div style="text-align:center;margin:20px 0;"><img src="${qrDataUrl}" alt="Ticket QR Code" width="200" height="200" style="background:#fff;padding:8px;border-radius:8px;" /></div>`
            : ""
        }
        <p style="text-align:center;">
          <a href="${passUrl}" style="display:inline-block;background:#F84565;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">Open Digital Pass</a>
        </p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:20px;">A calendar invite (.ics) is attached to this email.</p>
      </div>
    `,
    attachments,
  });
}

export async function sendShowReminderEmail({
  to,
  name,
  booking,
  show,
  movie,
}) {
  const title = movie?.title || "Your Movie";
  const seats = (booking.bookedSeats || []).join(", ");
  const showTime = formatShowTime(show?.showDateTime);
  const theater = resolveShowTheater(show || {});
  const passUrl = `${env.FRONTEND_URL}/my-bookings`;

  return sendEmail({
    to,
    subject: `Starts in 2 Hours: ${title} (FilmDoor Reminder)`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#09090B;color:#ffffff;padding:28px;border-radius:12px;">
        <h2 style="color:#F84565;margin-top:0;">Showtime Reminder</h2>
        <p>Hi ${name || "there"}, <strong>${title}</strong> starts in about 2 hours!</p>
        <p><strong>Cinema:</strong> ${theater.theaterName} (${theater.screen})<br/><strong>Time:</strong> ${showTime}<br/><strong>Seats:</strong> ${seats}<br/><strong>Ticket Code:</strong> <code>${booking.ticketCode}</code></p>
        <p style="margin-top:20px;">
          <a href="${passUrl}" style="display:inline-block;background:#F84565;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">View QR Pass</a>
        </p>
      </div>
    `,
  });
}

export async function sendWaitlistAlertEmail({
  to,
  name,
  movie,
  show,
  availableCount,
  bookingUrl,
}) {
  const title = movie?.title || "Your Movie";
  const showTime = formatShowTime(show?.showDateTime);
  const theater = resolveShowTheater(show || {});

  return sendEmail({
    to,
    subject: `Seats Just Opened Up for ${title}!`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#09090B;color:#ffffff;padding:28px;border-radius:12px;">
        <h2 style="color:#F84565;margin-top:0;">Seats Available Now</h2>
        <p>Hi ${name || "there"}, good news! <strong>${availableCount} seat(s)</strong> just opened up for <strong>${title}</strong> at <strong>${theater.theaterName}</strong> (${showTime}).</p>
        <p style="margin-top:20px;">
          <a href="${bookingUrl}" style="display:inline-block;background:#F84565;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">Grab Seats Now</a>
        </p>
      </div>
    `,
  });
}

export async function sendRefundConfirmationEmail({
  to,
  name,
  booking,
  movie,
  refundId,
}) {
  const title = movie?.title || "Your Movie";
  return sendEmail({
    to,
    subject: `Refund Processed: ${title} (FilmDoor)`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#09090B;color:#ffffff;padding:28px;border-radius:12px;">
        <h2 style="color:#F84565;margin-top:0;">Refund Confirmed</h2>
        <p>Hi ${name || "there"}, your booking for <strong>${title}</strong> (Seats: ${(booking.bookedSeats || []).join(", ")}) has been cancelled and refunded via Stripe.</p>
        <p style="color:#a1a1aa;font-size:13px;">Refund reference: <code>${refundId}</code>. Funds typically appear within 5 to 10 business days.</p>
      </div>
    `,
  });
}
