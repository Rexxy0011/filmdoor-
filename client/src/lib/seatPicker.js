const COLS = 9;

const ZONE_CONFIG = {
  front: { rows: ["A", "B"], targetRowIdx: 1 }, // B preferred over A
  center: { rows: ["C", "D", "E", "F", "G", "H"], targetRowIdx: 3.5 }, // F-G sweet spot
  back: { rows: ["I", "J"], targetRowIdx: 0 }, // I preferred over J
};

/**
 * Picks the best contiguous block of `count` seats strictly inside the chosen
 * pricing tier's rows (`front` = A-B, `center` = C-H, `back` = I-J), scoring by
 * proximity to the zone sweet spot while penalizing 1-seat orphan gaps.
 */
export function findBestSeats(occupiedSeats = {}, count = 2, zone = "center") {
  const cfg = ZONE_CONFIG[zone];
  if (!cfg || !count || count < 1 || count > 5) return null;

  const centerCol = (COLS + 1) / 2; // 5
  let best = null;
  let bestScore = Infinity;

  for (let r = 0; r < cfg.rows.length; r++) {
    const rowLetter = cfg.rows[r];
    const free = Array.from({ length: COLS }, (_, i) => {
      const seatId = `${rowLetter}${i + 1}`;
      return !occupiedSeats[seatId];
    });

    for (let start = 0; start <= COLS - count; start++) {
      let allFree = true;
      for (let k = 0; k < count; k++) {
        if (!free[start + k]) {
          allFree = false;
          break;
        }
      }
      if (!allFree) continue;

      const blockCenter = start + 1 + (count - 1) / 2;
      const rowDist = Math.abs(r - cfg.targetRowIdx);
      const colDist = Math.abs(blockCenter - centerCol);

      // Penalize leaving an isolated single free seat next to a wall or occupied seat
      let orphanPenalty = 0;
      const leftFree1 = start - 1 >= 0 && free[start - 1];
      const leftFree2 = start - 2 >= 0 && free[start - 2];
      if (leftFree1 && !leftFree2) orphanPenalty += 6;

      const rightIdx = start + count;
      const rightFree1 = rightIdx < COLS && free[rightIdx];
      const rightFree2 = rightIdx + 1 < COLS && free[rightIdx + 1];
      if (rightFree1 && !rightFree2) orphanPenalty += 6;

      const score = rowDist * 2.4 + colDist * 1.6 + orphanPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = Array.from(
          { length: count },
          (_, k) => `${rowLetter}${start + k + 1}`
        );
      }
    }
  }

  return best;
}
