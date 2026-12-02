import { FieldValue } from "../config/db.js";

export const TOTAL_SEATS = 90; // Rows A-J, 9 seats each
export const SEAT_REGEX = /^[A-J][1-9]$/;

/**
 * Normalizes occupiedSeats map (supporting both legacy string userId values
 * and structured { userId, status, expiresAt } objects).
 */
export function normalizeOccupiedSeats(raw = {}) {
  const out = {};
  for (const [seatId, val] of Object.entries(raw || {})) {
    if (!val) continue;
    if (typeof val === "string") {
      out[seatId] = { userId: val, status: "booked", expiresAt: null };
    } else if (typeof val === "object") {
      out[seatId] = {
        userId: val.userId || null,
        status: val.status || "booked",
        expiresAt: val.expiresAt || null,
      };
    }
  }
  return out;
}

export function buildSeatHoldUpdate(seats, { userId, expiresAt }) {
  const update = {};
  for (const s of seats) {
    update[`occupiedSeats.${s}`] = {
      userId,
      status: "held",
      expiresAt,
    };
  }
  return update;
}

export function buildSeatBookedUpdate(seats, userId) {
  const update = {};
  for (const s of seats) {
    update[`occupiedSeats.${s}`] = {
      userId,
      status: "booked",
      expiresAt: null,
    };
  }
  return update;
}

export function buildSeatUnset(seats) {
  const unset = {};
  for (const s of seats || []) {
    unset[`occupiedSeats.${s}`] = FieldValue.delete();
  }
  return unset;
}

export function countAvailableSeats(occupiedSeats = {}) {
  const taken = Object.keys(normalizeOccupiedSeats(occupiedSeats)).length;
  return Math.max(0, TOTAL_SEATS - taken);
}
