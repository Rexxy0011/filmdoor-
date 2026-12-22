import {
  movies,
  shows,
  bookings,
  FieldValue,
  Timestamp,
} from "../config/db.js";
import { nowPlaying, getMovie } from "../services/tmdb.js";
import { THEATERS, DEFAULT_THEATER_ID, getTheaterById } from "../lib/theaters.js";
import { ensureDemoAdminRecord } from "../lib/demoAdmin.js";
import { buildSeatBookedUpdate, calculateSeatsTotal } from "../lib/seats.js";
import { generateTicketCode } from "../services/tickets.js";

const TARGET_MOVIES = 15;

const SAMPLE_GUESTS = [
  { name: "Oliver Bennett", email: "oliver.bennett@example.com", seats: ["F4", "F5"], checkedIn: true },
  { name: "Amelia Patel", email: "amelia.patel@example.com", seats: ["I4", "I5"], checkedIn: false },
  { name: "Liam Campbell", email: "liam.campbell@example.com", seats: ["E4", "E5", "E6"], checkedIn: false },
  { name: "Sophia Clarke", email: "sophia.clarke@example.com", seats: ["B4", "B5"], checkedIn: true },
  { name: "Noah Hughes", email: "noah.hughes@example.com", seats: ["G4", "G5"], checkedIn: false },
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

  detailed.sort((a, b) => Number(!!b.trailerUrl) - Number(!!a.trailerUrl));
  const selected = detailed.slice(0, TARGET_MOVIES);

  let moviesSaved = 0;
  let showsCreated = 0;
  let showsBackfilled = 0;
  const baseDate = new Date();
  const defaultTheater = getTheaterById(DEFAULT_THEATER_ID);

  for (let idx = 0; idx < selected.length; idx++) {
    const movie = selected[idx];
    const { _id, ...movieData } = movie;
    await movies().doc(_id).set(movieData, { merge: true });
    moviesSaved++;

    const existingSnap = await shows().where("movie", "==", _id).get();
    const existingKeys = new Set();
    const batch = shows().firestore.batch();
    let batchCount = 0;

    // Backfill any legacy shows that do not have cinema metadata yet
    for (const doc of existingSnap.docs) {
      const data = doc.data();
      const dt = data.showDateTime?.toDate
        ? data.showDateTime.toDate()
        : new Date(data.showDateTime);
      const tId = data.theaterId || DEFAULT_THEATER_ID;
      existingKeys.add(`${tId}|${dt.getTime()}`);

      if (!data.theaterId) {
        const screenNum = (idx % defaultTheater.screens) + 1;
        batch.update(doc.ref, {
          theaterId: defaultTheater.id,
          theaterName: defaultTheater.name,
          theaterCity: defaultTheater.city,
          theaterAddress: defaultTheater.address,
          screen: `Screen ${screenNum}`,
        });
        batchCount++;
        showsBackfilled++;
      }
    }

    // Schedule upcoming shows across all 3 UK cinemas for the next 5 days
    for (let dayOffset = 0; dayOffset < 5; dayOffset++) {
      const day = new Date(baseDate);
      day.setDate(baseDate.getDate() + dayOffset);
      const y = day.getFullYear();
      const m = String(day.getMonth() + 1).padStart(2, "0");
      const d = String(day.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${d}`;

      for (const theater of THEATERS) {
        const screenNum = (idx % theater.screens) + 1;
        for (const slot of theater.slots) {
          const dt = new Date(`${dateStr}T${slot.time}:00`);
          if (dt.getTime() <= Date.now() + 30 * 60 * 1000) continue;
          const key = `${theater.id}|${dt.getTime()}`;
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);

          batch.set(shows().doc(), {
            movie: _id,
            theaterId: theater.id,
            theaterName: theater.name,
            theaterCity: theater.city,
            theaterAddress: theater.address,
            screen: `Screen ${screenNum}`,
            showDateTime: Timestamp.fromDate(dt),
            showPrice: slot.price,
            occupiedSeats: {},
          });
          batchCount++;
          showsCreated++;
        }
      }
    }

    if (batchCount > 0) {
      await batch.commit();
    }
    console.log(
      `[seed] ${idx + 1}. ${movie.title} (${_id}) | synced across ${THEATERS.length} UK cinemas`
    );
  }

  // Ensure the sandboxed Demo Admin record exists (never touches real admin accounts)
  await ensureDemoAdminRecord();
  console.log("[seed] Verified sandboxed demo-admin account record.");

  // Only seed non-sensitive sample bookings if the bookings collection is completely empty
  const existingBookings = await bookings().limit(1).get();
  let sampleBookingsCreated = 0;
  if (existingBookings.empty) {
    const upcomingSnap = await shows()
      .where("showDateTime", ">", new Date())
      .orderBy("showDateTime", "asc")
      .limit(SAMPLE_GUESTS.length)
      .get();

    for (let i = 0; i < Math.min(SAMPLE_GUESTS.length, upcomingSnap.docs.length); i++) {
      const guest = SAMPLE_GUESTS[i];
      const showDoc = upcomingSnap.docs[i];
      const showData = showDoc.data();
      const occupied = showData.occupiedSeats || {};
      if (guest.seats.some((s) => occupied[s])) continue;

      const bookingRef = bookings().doc();
      const amount = calculateSeatsTotal(guest.seats, showData.showPrice);
      const ticketCode = generateTicketCode(bookingRef.id, showDoc.id);
      const userId = `demo_guest_${i + 1}`;

      const batch = bookings().firestore.batch();
      batch.set(bookingRef, {
        user: { userId, name: guest.name, email: guest.email },
        show: showDoc.id,
        amount,
        bookedSeats: guest.seats,
        isPaid: true,
        status: "paid",
        isSample: true,
        ticketCode,
        paidAt: new Date(),
        checkedInAt: guest.checkedIn ? new Date() : null,
        createdAt: FieldValue.serverTimestamp(),
      });
      batch.update(showDoc.ref, buildSeatBookedUpdate(guest.seats, userId));
      await batch.commit();
      sampleBookingsCreated++;
    }
    console.log(`[seed] Created ${sampleBookingsCreated} non-sensitive sample booking(s).`);
  } else {
    console.log("[seed] Existing bookings detected; skipped sample bookings.");
  }

  console.log(
    `[seed] Done! ${moviesSaved} movies, ${showsBackfilled} backfilled, ${showsCreated} new UK cinema showtimes.`
  );
  process.exit(0);
}

seed().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
