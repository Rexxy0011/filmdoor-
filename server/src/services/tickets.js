import crypto from "crypto";
import QRCode from "qrcode";
import { env } from "../config/env.js";
import { resolveShowTheater } from "../lib/theaters.js";

function computeSignature(bookingId, showId) {
  return crypto
    .createHmac("sha256", env.TICKET_SIGNING_SECRET)
    .update(`${bookingId}:${showId}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
}

export function generateTicketCode(bookingId, showId) {
  const sig = computeSignature(bookingId, showId);
  return `FD-${bookingId}-${sig}`;
}

export function parseTicketCode(rawCode) {
  const trimmed = String(rawCode || "").trim();
  const match = /^(?:FD|QS)-([A-Za-z0-9_-]+)-([A-Fa-f0-9]{12})$/.exec(trimmed);
  if (!match) return null;
  return { bookingId: match[1], sig: match[2].toUpperCase() };
}

export function verifyTicketCode(rawCode, bookingId, showId) {
  const parsed = parseTicketCode(rawCode);
  if (!parsed || parsed.bookingId !== bookingId) return false;
  const expected = computeSignature(bookingId, showId);
  const a = Buffer.from(parsed.sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function generateTicketQrDataUrl(ticketCode) {
  return QRCode.toDataURL(ticketCode, {
    width: 280,
    margin: 2,
    color: { dark: "#09090B", light: "#FFFFFF" },
  });
}

function formatIcsUtc(date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function generateIcsCalendar({ booking, show, movie }) {
  const start = show?.showDateTime?.toDate
    ? show.showDateTime.toDate()
    : new Date(show?.showDateTime || Date.now());
  const durationMin = Number(movie?.runtime) || 120;
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  const now = new Date();

  const theater = resolveShowTheater(show || {});
  const title = movie?.title ? `FilmDoor: ${movie.title}` : "FilmDoor Movie";
  const seats = (booking.bookedSeats || []).join(", ");
  const description = [
    `Movie: ${movie?.title || "Movie"}`,
    `Cinema: ${theater.theaterName} (${theater.screen})`,
    `Seats: ${seats}`,
    booking.ticketCode ? `Ticket Code: ${booking.ticketCode}` : null,
    `Show your QR pass at the cinema entrance.`,
  ]
    .filter(Boolean)
    .join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FilmDoor//Movie Tickets//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:filmdoor-${booking._id}@filmdoor.app`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(`${theater.theaterName}, ${theater.theaterAddress}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(title)} starts in 1 hour!`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.join("\r\n");
}
