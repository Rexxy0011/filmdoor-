const ROWS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const COLS = 9;

const ZONE_TARGET_ROW = {
  center: 5.5, // Rows F-G (visual & acoustic sweet spot)
  back: 8.5, // Rows I-J (back VIP)
  front: 1.5, // Rows B-C (front)
};

/**
 * Picks the best contiguous block of `count` seats for the chosen zone.
 * Scores blocks by proximity to the zone's target row & horizontal center,
 * while heavily penalizing 1-seat orphan gaps.
 */
export function findBestSeats(occupiedSeats = {}, count = 2, zone = "center") {
  const targetRow = ZONE_TARGET_ROW[zone] ?? ZONE_TARGET_ROW.center;
  const centerCol = (COLS + 1) / 2; // 5

  let best = null;
  let bestScore = Infinity;

  for (let r = 0; r < ROWS.length; r++) {
    const rowLetter = ROWS[r];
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
      const rowDist = Math.abs(r - targetRow);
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
