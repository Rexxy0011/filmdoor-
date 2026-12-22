import { Router } from "express";
import { favorites, movies } from "../config/db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { blockDemoMutations } from "../middleware/blockDemoMutations.js";

export const favoritesRouter = Router();

favoritesRouter.use(requireAuth);
favoritesRouter.use(blockDemoMutations);

const favId = (userId, movieId) => `${userId}_${movieId}`;

favoritesRouter.get("/", async (req, res, next) => {
  try {
    const snap = await favorites().where("userId", "==", req.userId).get();
    const movieIds = snap.docs.map((d) => d.data().movieId);
    if (!movieIds.length) return res.json({ movies: [] });
    const movieSnaps = await Promise.all(
      movieIds.map((id) => movies().doc(id).get())
    );
    const out = movieSnaps
      .filter((s) => s.exists)
      .map((s) => ({ _id: s.id, ...s.data() }));
    res.json({ movies: out });
  } catch (e) {
    next(e);
  }
});

favoritesRouter.post("/:movieId/toggle", async (req, res, next) => {
  try {
    const id = favId(req.userId, req.params.movieId);
    const ref = favorites().doc(id);
    const existing = await ref.get();
    if (existing.exists) {
      await ref.delete();
      return res.json({ favorited: false });
    }
    await ref.set({ userId: req.userId, movieId: req.params.movieId });
    res.json({ favorited: true });
  } catch (e) {
    next(e);
  }
});
