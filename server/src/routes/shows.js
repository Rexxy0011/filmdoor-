import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { movies, shows, waitlist, FieldValue } from "../config/db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { getMovie, upcoming } from "../services/tmdb.js";
import { normalizeOccupiedSeats, countAvailableSeats } from "../lib/seats.js";
import {
  THEATERS,
  isValidTheaterId,
  resolveShowTheater,
} from "../lib/theaters.js";

export const showsRouter = Router();

function toLocalDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function getActiveMovies(theaterId = null) {
  const now = new Date();
  const snap = await shows().where("showDateTime", ">", now).get();
  const docs =
    theaterId && isValidTheaterId(theaterId)
      ? snap.docs.filter(
          (d) => resolveShowTheater(d.data()).theaterId === theaterId
        )
      : snap.docs;
  const movieIds = [...new Set(docs.map((d) => d.data().movie))];
  if (!movieIds.length) return [];
  const movieSnaps = await Promise.all(
    movieIds.map((id) => movies().doc(id).get())
  );
  return movieSnaps
    .filter((s) => s.exists)
    .map((s) => ({ _id: s.id, ...s.data() }));
}

showsRouter.get("/", async (req, res, next) => {
  try {
    const theater = req.query.theater ? String(req.query.theater).trim() : null;
    const out = await getActiveMovies(theater);
    res.json({ shows: out, theaters: THEATERS });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/upcoming", async (_req, res, next) => {
  try {
    const list = await upcoming();
    res.json({ movies: list });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/trailers", async (_req, res, next) => {
  try {
    const TARGET_TRAILERS = 15;
    const active = await getActiveMovies();
    const enriched = await Promise.all(
      active.slice(0, 20).map(async (m) => {
        if (m.trailerUrl) return m;
        try {
          const fetched = await getMovie(m._id);
          if (fetched.trailerUrl) {
            await movies()
              .doc(m._id)
              .update({ trailerUrl: fetched.trailerUrl })
              .catch(() => {});
            return { ...m, trailerUrl: fetched.trailerUrl };
          }
        } catch {
          // ignore TMDB fetch errors for individual items
        }
        return m;
      })
    );

    const trailers = enriched
      .filter((m) => m.trailerUrl)
      .map((m) => ({
        movieId: m._id,
        title: m.title,
        releaseDate: m.release_date || null,
        image: m.backdrop_path || m.poster_path,
        videoUrl: m.trailerUrl,
        isNowShowing: true,
      }));

    // Top up with recent upcoming TMDB trailers up to 15
    if (trailers.length < TARGET_TRAILERS) {
      const seen = new Set(trailers.map((t) => t.movieId));
      const upList = await upcoming(1).catch(() => []);
      for (const item of upList) {
        if (trailers.length >= TARGET_TRAILERS) break;
        if (seen.has(item._id)) continue;
        try {
          const full = await getMovie(item._id);
          if (full.trailerUrl && (full.backdrop_path || full.poster_path)) {
            seen.add(item._id);
            trailers.push({
              movieId: full._id,
              title: full.title,
              releaseDate: full.release_date || null,
              image: full.backdrop_path || full.poster_path,
              videoUrl: full.trailerUrl,
              isNowShowing: false,
            });
          }
        } catch {
          // skip individual failures
        }
      }
    }

    res.json({ trailers: trailers.slice(0, TARGET_TRAILERS) });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/search", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const active = await getActiveMovies();
    if (!q) return res.json({ shows: active });
    const filtered = active.filter((m) => {
      const title = (m.title || "").toLowerCase();
      const overview = (m.overview || "").toLowerCase();
      const genres = (m.genres || []).map((g) => g.name.toLowerCase()).join(" ");
      const casts = (m.casts || []).map((c) => c.name.toLowerCase()).join(" ");
      return (
        title.includes(q) ||
        overview.includes(q) ||
        genres.includes(q) ||
        casts.includes(q)
      );
    });
    res.json({ shows: filtered });
  } catch (e) {
    next(e);
  }
});

// Real-time Server-Sent Events stream backed by Firestore onSnapshot
showsRouter.get("/seats/:showId/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sendPayload = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const unsubscribe = shows()
    .doc(req.params.showId)
    .onSnapshot(
      (doc) => {
        if (!doc.exists) {
          sendPayload({ error: "Show not found" });
          return;
        }
        const s = doc.data();
        const occupiedSeats = normalizeOccupiedSeats(s.occupiedSeats);
        sendPayload({
          occupiedSeats,
          availableCount: countAvailableSeats(occupiedSeats),
          showPrice: s.showPrice,
          ...resolveShowTheater(s),
          showDateTime: s.showDateTime?.toDate
            ? s.showDateTime.toDate()
            : s.showDateTime,
        });
      },
      (err) => {
        console.error("[sse] Firestore snapshot error:", err.message);
        res.end();
      }
    );

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

showsRouter.get("/seats/:showId", async (req, res, next) => {
  try {
    const doc = await shows().doc(req.params.showId).get();
    if (!doc.exists) return res.status(404).json({ error: "Show not found" });
    const s = doc.data();
    const occupiedSeats = normalizeOccupiedSeats(s.occupiedSeats);
    res.json({
      occupiedSeats,
      availableCount: countAvailableSeats(occupiedSeats),
      showPrice: s.showPrice,
      ...resolveShowTheater(s),
      showDateTime: s.showDateTime.toDate
        ? s.showDateTime.toDate()
        : s.showDateTime,
    });
  } catch (e) {
    next(e);
  }
});

// Waitlist endpoints
const wlDocId = (showId, userId) => `${showId}_${userId}`;

showsRouter.get("/:showId/waitlist", requireAuth, async (req, res, next) => {
  try {
    const snap = await waitlist()
      .doc(wlDocId(req.params.showId, req.userId))
      .get();
    res.json({
      onWaitlist: snap.exists && snap.data().status === "waiting",
      status: snap.exists ? snap.data().status : null,
    });
  } catch (e) {
    next(e);
  }
});

showsRouter.post("/:showId/waitlist", requireAuth, async (req, res, next) => {
  try {
    const showSnap = await shows().doc(req.params.showId).get();
    if (!showSnap.exists) {
      return res.status(404).json({ error: "Show not found" });
    }
    const user = await clerkClient.users.getUser(req.userId);
    const email = user.emailAddresses?.[0]?.emailAddress;
    if (!email) {
      return res.status(400).json({ error: "Email required on Clerk account" });
    }
    const name =
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username ||
      email;

    await waitlist()
      .doc(wlDocId(req.params.showId, req.userId))
      .set({
        showId: req.params.showId,
        userId: req.userId,
        email,
        name,
        status: "waiting",
        createdAt: FieldValue.serverTimestamp(),
      });

    res.json({ onWaitlist: true });
  } catch (e) {
    next(e);
  }
});

showsRouter.delete("/:showId/waitlist", requireAuth, async (req, res, next) => {
  try {
    await waitlist().doc(wlDocId(req.params.showId, req.userId)).delete();
    res.json({ onWaitlist: false });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/:movieId", async (req, res, next) => {
  try {
    const { movieId } = req.params;
    const movieSnap = await movies().doc(movieId).get();
    if (!movieSnap.exists)
      return res.status(404).json({ error: "Movie not found" });

    let movieData = movieSnap.data();
    if (movieData.trailerUrl === undefined) {
      try {
        const fetched = await getMovie(movieId);
        movieData = { ...movieData, trailerUrl: fetched.trailerUrl || null };
        await movies()
          .doc(movieId)
          .update({ trailerUrl: fetched.trailerUrl || null })
          .catch(() => {});
      } catch {
        // ignore if TMDB lookup fails
      }
    }

    const snap = await shows().where("movie", "==", movieId).get();
    const now = Date.now();
    const upcomingShows = snap.docs
      .map((doc) => {
        const s = doc.data();
        const dt = s.showDateTime.toDate
          ? s.showDateTime.toDate()
          : new Date(s.showDateTime);
        return { doc, dt };
      })
      .filter(({ dt }) => dt.getTime() > now)
      .sort((a, b) => a.dt - b.dt);

    const dateTime = {};
    const theaterIdsPresent = new Set();
    for (const { doc, dt } of upcomingShows) {
      const s = doc.data();
      const t = resolveShowTheater(s);
      theaterIdsPresent.add(t.theaterId);
      const d = toLocalDateKey(dt);
      if (!dateTime[d]) dateTime[d] = [];
      dateTime[d].push({
        time: dt.toISOString(),
        showId: doc.id,
        showPrice: s.showPrice,
        ...t,
      });
    }

    const availableTheaters = THEATERS.filter((t) =>
      theaterIdsPresent.has(t.id)
    ).map(({ id, name, shortName, city, address }) => ({
      id,
      name,
      shortName,
      city,
      address,
    }));

    res.json({
      movie: { _id: movieSnap.id, ...movieData },
      dateTime,
      theaters: availableTheaters,
    });
  } catch (e) {
    next(e);
  }
});
