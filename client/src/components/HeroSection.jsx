import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  StarIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { publicApi } from "../lib/api";
import timeFormat from "../lib/timeFormat";

const CACHE_KEY = "filmdoor_hero_movies";
const AUTO_ADVANCE_MS = 6500;

function readCachedMovies() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch {
    return null;
  }
}

const HeroSection = () => {
  const navigate = useNavigate();
  const [movies, setMovies] = useState(() => readCachedMovies());
  const [loading, setLoading] = useState(() => !readCachedMovies());
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    publicApi("/api/shows")
      .then((d) => {
        const list = (d.shows || [])
          .filter((m) => m.backdrop_path || m.poster_path)
          .slice(0, 5);
        setMovies(list);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify(list));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {
        setMovies((prev) => prev || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const slideCount = movies?.length || 0;

  useEffect(() => {
    if (slideCount <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slideCount);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [slideCount, paused]);

  const goPrev = () =>
    setIndex((prev) => (prev - 1 + slideCount) % slideCount);
  const goNext = () => setIndex((prev) => (prev + 1) % slideCount);

  // Dark skeleton on cold load so old hero never flashes
  if (loading) {
    return (
      <div className="relative h-screen w-full bg-[#09090B] flex flex-col justify-center gap-5 px-6 md:px-16 lg:px-36">
        <div className="h-14 w-3/4 max-w-xl rounded-lg bg-white/10 animate-pulse mt-12" />
        <div className="h-5 w-64 rounded bg-white/10 animate-pulse" />
        <div className="space-y-2 max-w-lg">
          <div className="h-4 w-full rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-white/10 animate-pulse" />
        </div>
        <div className="flex gap-3 mt-2">
          <div className="h-11 w-36 rounded-full bg-[#F84565]/40 animate-pulse" />
          <div className="h-11 w-36 rounded-full bg-white/10 animate-pulse" />
        </div>
      </div>
    );
  }

  // Clean brand fallback only if database genuinely has 0 scheduled movies
  if (!slideCount) {
    return (
      <div className="relative flex flex-col items-start justify-center gap-4 px-6 md:px-16 lg:px-36 bg-gradient-to-br from-[#141418] via-[#09090B] to-[#1a0b10] h-screen">
        <span className="text-xs uppercase tracking-widest text-[#F84565] font-semibold mt-12">
          FilmDoor Cinema
        </span>
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-semibold max-w-[700px]">
          Big Screen Magic, Booked in Seconds
        </h1>
        <p className="max-w-lg text-gray-300">
          Browse upcoming releases, watch official trailers, pick your favorite
          seats live, and walk right in with your digital QR pass.
        </p>
        <button
          onClick={() => navigate("/releases")}
          className="mt-2 flex items-center gap-1 px-6 py-3 text-sm bg-[#F84565] hover:bg-[#D63854] text-white transition rounded-full font-medium cursor-pointer"
        >
          Browse Upcoming Releases
          <ArrowRight className="w-5 h-5 ml-1" />
        </button>
      </div>
    );
  }

  const current = movies[index % slideCount];
  const genres = current.genres?.length
    ? current.genres
        .slice(0, 3)
        .map((g) => g.name)
        .join(" | ")
    : "Now Showing";
  const year = current.release_date ? current.release_date.split("-")[0] : "";
  const runtime = current.runtime ? timeFormat(current.runtime) : "";

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative h-screen w-full overflow-hidden bg-[#09090B]"
    >
      {/* Cross-fading backdrop layers */}
      {movies.map((m, i) => {
        const bg = m.backdrop_path || m.poster_path;
        const active = i === index % slideCount;
        return (
          <div
            key={m._id}
            style={{ backgroundImage: `url("${bg}")` }}
            className={`absolute inset-0 bg-cover bg-center transition-opacity duration-700 ease-in-out ${
              active ? "opacity-100 scale-100" : "opacity-0 scale-105"
            }`}
          />
        );
      })}

      {/* Cinematic dark gradient scrims */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-[#09090B]/40" />

      {/* Spotlight content */}
      <div className="relative z-10 h-full flex flex-col items-start justify-center gap-4 px-6 md:px-16 lg:px-36">
        <h1 className="text-4xl sm:text-5xl md:text-[64px] md:leading-[4.25rem] font-semibold max-w-[740px] mt-12">
          {current.title}
        </h1>

        <div className="flex flex-wrap items-center gap-4 text-gray-300 text-sm md:text-base">
          {current.vote_average > 0 && (
            <div className="flex items-center gap-1 text-white font-medium">
              <StarIcon className="w-4 h-4 text-[#F84565] fill-[#F84565]" />
              {Number(current.vote_average).toFixed(1)}
            </div>
          )}
          <span>{genres}</span>
          {year && (
            <div className="flex items-center gap-1">
              <CalendarIcon className="w-4 h-4" /> {year}
            </div>
          )}
          {runtime && (
            <div className="flex items-center gap-1">
              <ClockIcon className="w-4 h-4" /> {runtime}
            </div>
          )}
        </div>

        <p className="max-w-lg text-gray-300 line-clamp-3">
          {current.overview}
        </p>

        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button
            onClick={() => {
              navigate(`/movies/${current._id}`);
              scrollTo(0, 0);
            }}
            className="flex items-center gap-1 px-6 py-3 text-sm bg-[#F84565] hover:bg-[#D63854] text-white transition rounded-full font-medium cursor-pointer active:scale-95"
          >
            Book Tickets
            <ArrowRight className="w-5 h-5 ml-1" />
          </button>
          <button
            onClick={() => {
              navigate("/movies");
              scrollTo(0, 0);
            }}
            className="flex items-center gap-1 px-6 py-3 text-sm border border-white/35 hover:bg-white/10 text-white transition rounded-full font-medium cursor-pointer"
          >
            Explore Movies
          </button>
        </div>
      </div>

      {/* Carousel navigation & slide indicators */}
      {slideCount > 1 && (
        <div className="absolute bottom-8 inset-x-6 md:inset-x-16 lg:inset-x-36 z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {movies.map((m, i) => {
              const active = i === index % slideCount;
              return (
                <button
                  key={m._id}
                  type="button"
                  aria-label={`Spotlight ${m.title}`}
                  onClick={() => setIndex(i)}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    active
                      ? "w-8 bg-[#F84565]"
                      : "w-2 bg-white/35 hover:bg-white/60"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous spotlight"
              onClick={goPrev}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 backdrop-blur text-white transition cursor-pointer"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next spotlight"
              onClick={goNext}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 backdrop-blur text-white transition cursor-pointer"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HeroSection;
