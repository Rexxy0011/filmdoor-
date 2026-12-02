import { env } from "../config/env.js";

const TMDB = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/original";

async function tmdb(path) {
  const res = await fetch(`${TMDB}${path}`, {
    headers: {
      Authorization: `Bearer ${env.TMDB_READ_TOKEN}`,
      accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${await res.text()}`);
  return res.json();
}

const imgUrl = (p) => (p ? `${IMG}${p}` : null);

export async function nowPlaying(page = 1) {
  const data = await tmdb(`/movie/now_playing?language=en-US&page=${page}`);
  return (data.results || []).map((m) => ({
    _id: String(m.id),
    id: m.id,
    title: m.title,
    poster_path: imgUrl(m.poster_path),
    backdrop_path: imgUrl(m.backdrop_path),
    release_date: m.release_date,
    vote_average: m.vote_average,
    original_language: m.original_language,
    overview: m.overview,
  }));
}

export async function upcoming(page = 1) {
  const data = await tmdb(`/movie/upcoming?language=en-US&page=${page}`);
  return (data.results || []).map((m) => ({
    _id: String(m.id),
    id: m.id,
    title: m.title,
    poster_path: imgUrl(m.poster_path),
    backdrop_path: imgUrl(m.backdrop_path),
    release_date: m.release_date,
    vote_average: m.vote_average,
    original_language: m.original_language,
    overview: m.overview,
  }));
}

function pickTrailerUrl(videos) {
  const list = (videos?.results || []).filter((v) => v.site === "YouTube");
  const preferred =
    list.find((v) => v.type === "Trailer" && v.official) ||
    list.find((v) => v.type === "Trailer") ||
    list.find((v) => v.type === "Teaser") ||
    list[0];
  return preferred ? `https://www.youtube.com/watch?v=${preferred.key}` : null;
}

export async function getMovie(tmdbId) {
  const data = await tmdb(
    `/movie/${tmdbId}?append_to_response=credits,videos&language=en-US`
  );
  return {
    _id: String(data.id),
    title: data.title,
    overview: data.overview,
    poster_path: imgUrl(data.poster_path),
    backdrop_path: imgUrl(data.backdrop_path),
    genres: (data.genres || []).map((g) => ({ id: g.id, name: g.name })),
    casts: (data.credits?.cast || []).slice(0, 12).map((c) => ({
      name: c.name,
      character: c.character,
      profile_path: imgUrl(c.profile_path),
    })),
    trailerUrl: pickTrailerUrl(data.videos),
    release_date: data.release_date,
    original_language: data.original_language,
    tagline: data.tagline,
    vote_average: data.vote_average,
    vote_count: data.vote_count,
    runtime: data.runtime,
  };
}
