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

export function getTierPrice(tierKey, basePrice) {
  const tier = SEAT_TIERS[tierKey] || SEAT_TIERS.standard;
  return Number(Math.max(5, Number(basePrice) + tier.delta).toFixed(2));
}

export function getSeatPrice(seatId, basePrice) {
  const tier = getSeatTier(seatId);
  return Number(Math.max(5, Number(basePrice) + tier.delta).toFixed(2));
}

export function calculateSeatsTotal(seats = [], basePrice = 0) {
  const total = seats.reduce((sum, s) => sum + getSeatPrice(s, basePrice), 0);
  return Number(total.toFixed(2));
}
