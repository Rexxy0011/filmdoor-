import { movies, shows, Timestamp } from "../config/db.js";
import { nowPlaying, getMovie } from "../services/tmdb.js";

const TARGET_MOVIES = 15;
// Realistic UK GBP pricing by time of day (Vue / Odeon / Cineworld / London West End range)
const SHOW_SLOTS = [
  { time: "13:30", basePrices: [9.5, 10.0, 10.5, 11.0] }, // Matinee
  { time: "16:45", basePrices: [12.5, 13.0, 13.5, 14.5] }, // Standard afternoon
  { time: "19:30", basePrices: [15.5, 16.5, 17.5, 18.5] }, // Peak evening / IMAX
];

async function seed() {
  console.log("[seed] Fetching TMDB now-playing movies (pages 1-2)...");
  const [p1, p2] = await Promise.all([nowPlaying(1), nowPlaying(2)]);
  const seen = new Set();
  const list = [...p1, ...p2].filter((m) => {
    if (seen.has(m._id)) return false;
    seen.add(m._id);
    return true;
  });

  if (!list.length) {
    throw new Error("TMDB returned no now-playing movies");
  }

  // Fetch full details (cast, genres, runtime, official YouTube trailers)
  const detailed = [];
  for (const item of list.slice(0, 32)) {
    try {
      const full = await getMovie(item.id);
      if (full.poster_path && full.backdrop_path) {
        detailed.push(full);
      }
      const withTrailers = detailed.filter((m) => m.trailerUrl).length;
      if (withTrailers >= TARGET_MOVIES && detailed.length >= TARGET_MOVIES) {
        break;
      }
    } catch (err) {
      console.warn(`[seed] Skipping TMDB ${item.id}: ${err.message}`);
    }
  }

  // Prioritize movies that have official YouTube trailers
  detailed.sort((a, b) => Number(!!b.trailerUrl) - Number(!!a.trailerUrl));
  const selected = detailed.slice(0, TARGET_MOVIES);

  let moviesSaved = 0;
  let showsCreated = 0;
  const baseDate = new Date();

  for (let idx = 0; idx < selected.length; idx++) {
    const movie = selected[idx];
    const { _id, ...movieData } = movie;
    await movies().doc(_id).set(movieData, { merge: true });
    moviesSaved++;

    const existingSnap = await shows().where("movie", "==", _id).get();
    const existingMs = new Set(
      existingSnap.docs.map((d) => {
        const dt = d.data().showDateTime;
        return (dt?.toDate ? dt.toDate() : new Date(dt)).getTime();
      })
    );

    const batch = shows().firestore.batch();
    let batchCount = 0;

    // Schedule upcoming shows across the next 5 days with realistic UK time-of-day pricing
    for (let dayOffset = 0; dayOffset < 5; dayOffset++) {
      const day = new Date(baseDate);
      day.setDate(baseDate.getDate() + dayOffset);
      const y = day.getFullYear();
      const m = String(day.getMonth() + 1).padStart(2, "0");
      const d = String(day.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${d}`;

      for (const slot of SHOW_SLOTS) {
        const dt = new Date(`${dateStr}T${slot.time}:00`);
        if (dt.getTime() <= Date.now() + 30 * 60 * 1000) continue;
        if (existingMs.has(dt.getTime())) continue;
        existingMs.add(dt.getTime());

        const price = slot.basePrices[idx % slot.basePrices.length];
        batch.set(shows().doc(), {
          movie: _id,
          showDateTime: Timestamp.fromDate(dt),
          showPrice: price,
          occupiedSeats: {},
        });
        batchCount++;
        showsCreated++;
      }
    }

    if (batchCount > 0) {
      await batch.commit();
    }
    console.log(
      `[seed] ${idx + 1}. ${movie.title} (${_id}) | trailer: ${
        movie.trailerUrl ? "yes" : "no"
      }, added ${batchCount} show(s) (UK £9.50-£18.50)`
    );
  }

  console.log(
    `[seed] Done! Seeded ${moviesSaved} movies and ${showsCreated} new upcoming showtimes.`
  );
  process.exit(0);
}

seed().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
