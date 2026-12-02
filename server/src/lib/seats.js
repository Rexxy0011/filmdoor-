import { FieldValue } from "../config/db.js";

export const TOTAL_SEATS = 90; // Rows A-J, 9 seats each
export const SEAT_REGEX = /^[A-J][1-9]$/;

export const SEAT_TIERS = {
  front: { key: "front", label: "Front Saver", delta: -1.5, rows: ["A", "B"] },
  standard: {
    key: "standard",
    label: "Standard",
    delta: 0,
    rows: ["C", "D", "E", "F", "G", "H"],
  },
  vip: { key: "vip", label: "VIP Recliner", delta: 3.0, rows: ["I", "J"] },
};

export function getSeatTier(seatId) {
  const row = String(seatId || "").trim().toUpperCase()[0];
  if (SEAT_TIERS.front.rows.includes(row)) return SEAT_TIERS.front;
  if (SEAT_TIERS.vip.rows.includes(row)) return SEAT_TIERS.vip;
  return SEAT_TIERS.standard;
}

export function getSeatPrice(seatId, basePrice) {
  const tier = getSeatTier(seatId);
  return Number(Math.max(5, Number(basePrice) + tier.delta).toFixed(2));
}

export function getZonePrice(zone, basePrice) {
  const delta = zone === "front" ? -1.5 : zone === "back" ? 3.0 : 0;
  return Number(Math.max(5, Number(basePrice) + delta).toFixed(2));
}

export function calculateSeatsTotal(seats = [], basePrice = 0) {
  const total = seats.reduce((sum, s) => sum + getSeatPrice(s, basePrice), 0);
  return Number(total.toFixed(2));
}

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
