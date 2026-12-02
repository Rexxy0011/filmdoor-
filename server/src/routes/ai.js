import { Router } from "express";
import { movies, shows } from "../config/db.js";
import { countAvailableSeats, getZonePrice } from "../lib/seats.js";
import { resolveShowTheater } from "../lib/theaters.js";
import { recommendShows } from "../services/gemini.js";

export const aiRouter = Router();

function toLocalDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

aiRouter.post("/recommend", async (req, res, next) => {
  try {
    const query = String(req.body?.query || "").trim();
    if (!query || query.length < 2) {
      return res
        .status(400)
        .json({ error: "Tell us what kind of movie night you're looking for" });
    }
    if (query.length > 300) {
      return res.status(400).json({ error: "Prompt is too long (max 300 chars)" });
    }

    const now = new Date();
    const showSnap = await shows()
      .where("showDateTime", ">", now)
      .orderBy("showDateTime", "asc")
      .get();

    if (showSnap.empty) {
      return res.json({
        partySize: null,
        zone: null,
        summary: "No upcoming showtimes are scheduled yet.",
        picks: [],
        poweredBy: "none",
      });
    }

    const movieIds = [...new Set(showSnap.docs.map((d) => d.data().movie))];
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const movieById = Object.fromEntries(
      movieSnaps.filter((s) => s.exists).map((s) => [s.id, { _id: s.id, ...s.data() }])
    );

    const catalog = [];
    const catalogByShowId = {};
    for (const doc of showSnap.docs) {
      const s = doc.data();
      const movie = movieById[s.movie];
      if (!movie) continue;
      const dt = s.showDateTime?.toDate
        ? s.showDateTime.toDate()
        : new Date(s.showDateTime);
      const dateKey = toLocalDateKey(dt);
      const localTime = dt.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
      const theater = resolveShowTheater(s);
      const entry = {
        showId: doc.id,
        movieId: movie._id,
        title: movie.title,
        poster_path: movie.poster_path,
        backdrop_path: movie.backdrop_path,
        genres: (movie.genres || []).map((g) => g.name),
        voteAverage: movie.vote_average || 0,
        runtime: movie.runtime || null,
        overview: movie.overview || "",
        showDateTime: dt.toISOString(),
        dateKey,
        localTime,
        showPrice: s.showPrice,
        availableCount: countAvailableSeats(s.occupiedSeats),
        ...theater,
      };
      catalog.push(entry);
      catalogByShowId[doc.id] = entry;
    }

    const result = await recommendShows({
      query,
      catalog,
      nowIso: now.toISOString(),
    });

    const enrichedPicks = result.picks
      .map((p) => {
        const c = catalogByShowId[p.showId];
        if (!c) return null;
        const unitPrice = result.zone
          ? getZonePrice(result.zone, c.showPrice)
          : c.showPrice;
        const params = new URLSearchParams({
          showId: c.showId,
          theater: c.theaterId,
        });
        if (result.partySize) params.set("autoPick", String(result.partySize));
        if (result.zone) params.set("zone", result.zone);
        return {
          ...c,
          reason: p.reason,
          partySize: result.partySize,
          zone: result.zone,
          unitPrice: Number(unitPrice.toFixed(2)),
          estimatedTotal: result.partySize
            ? Number((unitPrice * result.partySize).toFixed(2))
            : null,
          bookingUrl: `/movies/${c.movieId}/${c.dateKey}?${params.toString()}`,
        };
      })
      .filter(Boolean);

    res.json({
      partySize: result.partySize,
      zone: result.zone,
      summary: result.summary,
      poweredBy: result.poweredBy,
      picks: enrichedPicks,
    });
  } catch (e) {
    next(e);
  }
});
