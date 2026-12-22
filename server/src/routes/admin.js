import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { blockDemoMutations } from "../middleware/blockDemoMutations.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import {
  clearDemoAuthCookie,
  ensureDemoAdminRecord,
  setDemoAuthCookie,
  signDemoAdminToken,
} from "../lib/demoAdmin.js";
import {
  movies,
  shows,
  bookings,
  Timestamp,
} from "../config/db.js";
import { nowPlaying, getMovie } from "../services/tmdb.js";
import { parseTicketCode, verifyTicketCode } from "../services/tickets.js";
import {
  DEFAULT_THEATER_ID,
  getTheaterById,
  resolveShowTheater,
} from "../lib/theaters.js";

export const adminRouter = Router();

const demoLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many demo login attempts. Please wait a few minutes and try again.",
});

function maskEmail(email) {
  if (!email || typeof email !== "string" || !email.includes("@")) return "";
  const [local, domain] = email.split("@");
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

adminRouter.get("/demo-status", (_req, res) => {
  res.json({ enabled: env.ENABLE_DEMO_ADMIN });
});

adminRouter.post("/demo-login", demoLoginLimiter, async (req, res, next) => {
  try {
    if (!env.ENABLE_DEMO_ADMIN) {
      return res.status(403).json({
        success: false,
        code: "DEMO_DISABLED",
        message: "Demo Admin mode is disabled.",
      });
    }

    const demoUser = await ensureDemoAdminRecord();
    const { token, expiresAt, maxAgeSeconds } = signDemoAdminToken(demoUser);
    setDemoAuthCookie(res, req, token, maxAgeSeconds);

    res.json({
      success: true,
      token,
      expiresAt,
      user: demoUser,
    });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/demo-logout", (req, res) => {
  clearDemoAuthCookie(res, req);
  res.json({ success: true });
});

adminRouter.get("/is-admin", requireAuth, async (req, res, next) => {
  try {
    if (req.user?.isDemo === true) {
      return res.json({
        isAdmin: true,
        isDemo: true,
        user: {
          id: req.user.userId,
          email: req.user.email,
          name: req.user.name,
          role: "admin",
          isDemo: true,
        },
      });
    }
    const user = await clerkClient.users.getUser(req.userId);
    res.json({
      isAdmin: user.publicMetadata?.role === "admin",
      isDemo: false,
    });
  } catch (e) {
    next(e);
  }
});

adminRouter.use(requireAdmin);
adminRouter.use(blockDemoMutations);

adminRouter.get("/tmdb/now-playing", async (_req, res, next) => {
  try {
    res.json({ movies: await nowPlaying() });
  } catch (e) {
    next(e);
  }
});

adminRouter.get("/tmdb/movie/:tmdbId", async (req, res, next) => {
  try {
    res.json({ movie: await getMovie(req.params.tmdbId) });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/shows", async (req, res, next) => {
  try {
    const { tmdbId, showsInput, showPrice, theaterId, screen } = req.body || {};
    const parsedPrice = Number(showPrice);
    if (
      !tmdbId ||
      !showsInput ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0
    ) {
      return res.status(400).json({
        error: "tmdbId, showsInput, and a positive showPrice are required",
      });
    }

    const theater = getTheaterById(theaterId || DEFAULT_THEATER_ID);
    const screenLabel = String(screen || "Screen 1").trim() || "Screen 1";

    const movieId = String(tmdbId);
    const movieRef = movies().doc(movieId);
    const movieSnap = await movieRef.get();
    if (!movieSnap.exists) {
      const fetched = await getMovie(movieId);
      const { _id, ...rest } = fetched;
      await movieRef.set(rest);
    }

    const existingSnap = await shows().where("movie", "==", movieId).get();
    const existingKeys = new Set(
      existingSnap.docs.map((d) => {
        const data = d.data();
        const dt = data.showDateTime;
        const ms = (dt?.toDate ? dt.toDate() : new Date(dt)).getTime();
        return `${data.theaterId || DEFAULT_THEATER_ID}|${ms}`;
      })
    );

    const now = Date.now();
    let created = 0;
    let skipped = 0;
    const batch = shows().firestore.batch();
    for (const [date, times] of Object.entries(showsInput)) {
      for (const time of times) {
        const dt = new Date(`${date}T${time}:00`);
        if (isNaN(dt.getTime()) || dt.getTime() <= now) {
          skipped++;
          continue;
        }
        const key = `${theater.id}|${dt.getTime()}`;
        if (existingKeys.has(key)) {
          skipped++;
          continue;
        }
        existingKeys.add(key);
        const ref = shows().doc();
        batch.set(ref, {
          movie: movieId,
          theaterId: theater.id,
          theaterName: theater.name,
          theaterCity: theater.city,
          theaterAddress: theater.address,
          screen: screenLabel,
          showDateTime: Timestamp.fromDate(dt),
          showPrice: parsedPrice,
          occupiedSeats: {},
        });
        created++;
      }
    }
    if (!created) {
      return res
        .status(400)
        .json({ error: "No valid future (non-duplicate) showtimes provided" });
    }
    await batch.commit();
    res.json({ created, skipped });
  } catch (e) {
    next(e);
  }
});

adminRouter.delete("/shows/:showId", async (req, res, next) => {
  try {
    const showRef = shows().doc(req.params.showId);
    const showSnap = await showRef.get();
    if (!showSnap.exists) {
      return res.status(404).json({ error: "Show not found" });
    }

    const bookingSnap = await bookings()
      .where("show", "==", req.params.showId)
      .get();
    const hasActivePaid = bookingSnap.docs.some(
      (d) => d.data().isPaid && d.data().status !== "refunded"
    );
    if (hasActivePaid) {
      return res
        .status(409)
        .json({ error: "Cannot delete a show that has active paid bookings" });
    }

    const batch = shows().firestore.batch();
    bookingSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(showRef);
    await batch.commit();

    res.json({ deleted: true });
  } catch (e) {
    next(e);
  }
});

adminRouter.post("/check-in", async (req, res, next) => {
  try {
    const rawCode = String(req.body?.ticketCode || "").trim();
    const parsed = parseTicketCode(rawCode);
    if (!parsed) {
      return res.status(400).json({
        valid: false,
        status: "invalid",
        message: "Malformed ticket code",
      });
    }

    const bookingRef = bookings().doc(parsed.bookingId);
    const snap = await bookingRef.get();
    if (!snap.exists) {
      return res.status(404).json({
        valid: false,
        status: "invalid",
        message: "Ticket not found",
      });
    }

    const b = snap.data();
    if (!verifyTicketCode(rawCode, snap.id, b.show)) {
      return res.status(400).json({
        valid: false,
        status: "invalid",
        message: "Invalid ticket signature",
      });
    }

    const showSnap = await shows().doc(b.show).get();
    const show = showSnap.exists ? showSnap.data() : null;
    const movieSnap = show ? await movies().doc(show.movie).get() : null;
    const movie = movieSnap?.exists ? movieSnap.data() : null;
    const theater = show ? resolveShowTheater(show) : null;

    const ticketSummary = {
      bookingId: snap.id,
      ticketCode: b.ticketCode,
      customerName: b.user?.name || "Guest",
      seats: b.bookedSeats || [],
      movieTitle: movie?.title || "Unknown Movie",
      theaterName: theater?.theaterName || null,
      screen: theater?.screen || null,
      showDateTime: show?.showDateTime?.toDate
        ? show.showDateTime.toDate()
        : show?.showDateTime || null,
    };

    if (b.status === "refunded") {
      return res.json({
        valid: false,
        status: "refunded",
        message: "Ticket was refunded and is no longer valid",
        ticket: ticketSummary,
      });
    }

    if (!b.isPaid) {
      return res.json({
        valid: false,
        status: "unpaid",
        message: "Ticket payment has not been completed",
        ticket: ticketSummary,
      });
    }

    if (b.checkedInAt) {
      const checkedInAt = b.checkedInAt.toDate
        ? b.checkedInAt.toDate()
        : b.checkedInAt;
      return res.json({
        valid: false,
        status: "already_used",
        message: "Ticket has already been scanned",
        checkedInAt,
        ticket: ticketSummary,
      });
    }

    const now = new Date();
    await bookingRef.update({
      checkedInAt: now,
      checkedInBy: req.userId,
    });

    res.json({
      valid: true,
      status: "checked_in",
      message: "Check-in successful. Enjoy the show!",
      checkedInAt: now,
      ticket: ticketSummary,
    });
  } catch (e) {
    next(e);
  }
});

adminRouter.get("/shows", async (_req, res, next) => {
  try {
    const snap = await shows().orderBy("showDateTime", "desc").get();
    const movieIds = [...new Set(snap.docs.map((d) => d.data().movie))];
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const movieById = Object.fromEntries(
      movieSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );
    const out = snap.docs.map((d) => {
      const s = d.data();
      return {
        _id: d.id,
        ...s,
        ...resolveShowTheater(s),
        movie: movieById[s.movie] || null,
        showDateTime: s.showDateTime.toDate
          ? s.showDateTime.toDate()
          : s.showDateTime,
      };
    });
    res.json({ shows: out });
  } catch (e) {
    next(e);
  }
});

adminRouter.get("/bookings", async (req, res, next) => {
  try {
    const isDemo = req.user?.isDemo === true;
    const snap = await bookings().orderBy("createdAt", "desc").get();
    const showIds = [...new Set(snap.docs.map((d) => d.data().show))];
    const showSnaps = await Promise.all(
      showIds.map((id) => shows().doc(id).get())
    );
    const showById = Object.fromEntries(
      showSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );
    const movieIds = [
      ...new Set(Object.values(showById).map((s) => s.movie)),
    ];
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const movieById = Object.fromEntries(
      movieSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );
    const out = snap.docs.map((d) => {
      const b = d.data();
      const s = showById[b.show];
      const movie = s ? movieById[s.movie] : null;
      const sanitizedBooking = isDemo
        ? {
            amount: b.amount,
            bookedSeats: b.bookedSeats || [],
            isPaid: Boolean(b.isPaid),
            status: b.status || (b.isPaid ? "paid" : "pending"),
            show: b.show,
            user: {
              name: b.user?.name || "Guest",
              email: maskEmail(b.user?.email),
            },
            ticketCode: b.ticketCode ? "FD-DEMO-REDACTED" : null,
          }
        : b;
      return {
        _id: d.id,
        ...sanitizedBooking,
        checkedInAt: b.checkedInAt?.toDate
          ? b.checkedInAt.toDate()
          : b.checkedInAt || null,
        show: s
          ? {
              _id: b.show,
              ...s,
              ...resolveShowTheater(s),
              movie,
              showDateTime: s.showDateTime.toDate
                ? s.showDateTime.toDate()
                : s.showDateTime,
            }
          : null,
      };
    });
    res.json({ bookings: out });
  } catch (e) {
    next(e);
  }
});

adminRouter.get("/dashboard", async (_req, res, next) => {
  try {
    const paidSnap = await bookings().where("isPaid", "==", true).get();
    let totalRevenue = 0;
    let activePaidBookings = 0;
    const userIds = new Set();
    paidSnap.forEach((d) => {
      const b = d.data();
      if (b.status === "refunded") return;
      activePaidBookings++;
      totalRevenue += b.amount || 0;
      if (b.user?.userId) userIds.add(b.user.userId);
    });

    const totalUser = await clerkClient.users
      .getCount()
      .catch(() => userIds.size);

    const futureSnap = await shows()
      .where("showDateTime", ">", new Date())
      .orderBy("showDateTime", "asc")
      .get();
    const movieIds = [
      ...new Set(futureSnap.docs.map((d) => d.data().movie)),
    ];
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const movieById = Object.fromEntries(
      movieSnaps.filter((s) => s.exists).map((s) => [s.id, s.data()])
    );
    const activeShows = futureSnap.docs.map((d) => {
      const s = d.data();
      return {
        _id: d.id,
        ...s,
        ...resolveShowTheater(s),
        movie: movieById[s.movie] || null,
        showDateTime: s.showDateTime.toDate
          ? s.showDateTime.toDate()
          : s.showDateTime,
      };
    });

    res.json({
      totalBookings: activePaidBookings,
      totalRevenue,
      totalUser,
      activeShows,
    });
  } catch (e) {
    next(e);
  }
});
