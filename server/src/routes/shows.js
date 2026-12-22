import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { movies, shows, waitlist, FieldValue } from "../config/db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { blockDemoMutations } from "../middleware/blockDemoMutations.js";
import { getMovie, upcoming } from "../services/tmdb.js";
import { normalizeOccupiedSeats, countAvailableSeats } from "../lib/seats.js";
import {
  THEATERS,
  isValidTheaterId,
  resolveShowTheater,
} from "../lib/theaters.js";

export const showsRouter = Router();

const CACHE_TTL_MS = 5 * 60 * 1000;
const moviesCache = { data: null, expiresAt: 0 };
const theaterMoviesCache = new Map();
const movieDetailCache = new Map();
const trailersCache = { data: null, expiresAt: 0 };
const upcomingCache = { data: null, expiresAt: 0 };

function toLocalDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function getAllMoviesCached() {
  if (moviesCache.data && Date.now() < moviesCache.expiresAt) {
    return moviesCache.data;
  }
  const snap = await movies().get();
  const list = snap.docs.map((s) => ({ _id: s.id, ...s.data() }));
  moviesCache.data = list;
  moviesCache.expiresAt = Date.now() + CACHE_TTL_MS;
  return list;
}

async function getActiveMovies(theaterId = null) {
  const allMovies = await getAllMoviesCached();
  if (!theaterId || !isValidTheaterId(theaterId)) {
    return allMovies;
  }
  const cached = theaterMoviesCache.get(theaterId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  const now = Date.now();
  const snap = await shows()
    .where("theaterId", "==", theaterId)
    .select("movie", "showDateTime")
    .get();
  const activeIds = new Set();
  for (const d of snap.docs) {
    const data = d.data();
    const dt = data.showDateTime?.toDate
      ? data.showDateTime.toDate()
      : new Date(data.showDateTime);
    if (dt.getTime() > now) activeIds.add(data.movie);
  }
  const filtered = allMovies.filter((m) => activeIds.has(m._id));
  theaterMoviesCache.set(theaterId, {
    data: filtered,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  return filtered;
}

showsRouter.get("/", async (req, res, next) => {
  try {
    const theater = req.query.theater ? String(req.query.theater).trim() : null;
    const out = await getActiveMovies(theater);
    res.setHeader(
      "Cache-Control",
      "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
    );
    res.json({ shows: out, theaters: THEATERS });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/upcoming", async (_req, res, next) => {
  try {
    if (upcomingCache.data && Date.now() < upcomingCache.expiresAt) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=300, s-maxage=600, stale-while-revalidate=1200"
      );
      return res.json({ movies: upcomingCache.data });
    }
    const list = await upcoming();
    upcomingCache.data = list;
    upcomingCache.expiresAt = Date.now() + 10 * 60 * 1000;
    res.setHeader(
      "Cache-Control",
      "public, max-age=300, s-maxage=600, stale-while-revalidate=1200"
    );
    res.json({ movies: list });
  } catch (e) {
    next(e);
  }
});

showsRouter.get("/trailers", async (_req, res, next) => {
  try {
    if (trailersCache.data && Date.now() < trailersCache.expiresAt) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=300, s-maxage=600, stale-while-revalidate=1200"
      );
      return res.json({ trailers: trailersCache.data });
    }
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

    const finalTrailers = trailers.slice(0, TARGET_TRAILERS);
    trailersCache.data = finalTrailers;
    trailersCache.expiresAt = Date.now() + 10 * 60 * 1000;
    res.setHeader(
      "Cache-Control",
      "public, max-age=300, s-maxage=600, stale-while-revalidate=1200"
    );
    res.json({ trailers: finalTrailers });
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

showsRouter.post(
  "/:showId/waitlist",
  requireAuth,
  blockDemoMutations,
  async (req, res, next) => {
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

showsRouter.delete(
  "/:showId/waitlist",
  requireAuth,
  blockDemoMutations,
  async (req, res, next) => {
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
    const cached = movieDetailCache.get(movieId);
    if (cached && Date.now() < cached.expiresAt) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
      );
      return res.json(cached.data);
    }

    const [movieSnap, snap] = await Promise.all([
      movies().doc(movieId).get(),
      shows().where("movie", "==", movieId).get(),
    ]);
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

    const payload = {
      movie: { _id: movieSnap.id, ...movieData },
      dateTime,
      theaters: availableTheaters,
    };
    movieDetailCache.set(movieId, {
      data: payload,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });
    res.setHeader(
      "Cache-Control",
      "public, max-age=30, s-maxage=120, stale-while-revalidate=300"
    );
    res.json(payload);
  } catch (e) {
    next(e);
  }
});
