import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import MovieCard from "../components/MovieCard";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import SmartBookBar from "../components/SmartBookBar";
import { getCachedPublicApi, publicApi } from "../lib/api";
import { THEATERS } from "../lib/theaters";

const Movies = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTheater = searchParams.get("theater") || "";
  const apiPath = activeTheater
    ? `/api/shows?theater=${encodeURIComponent(activeTheater)}`
    : "/api/shows";
  const [shows, setShows] = useState(
    () => getCachedPublicApi(apiPath)?.shows ?? null
  );

  useEffect(() => {
    const cached = getCachedPublicApi(apiPath);
    if (cached) {
      setShows(cached.shows || []);
      return;
    }
    publicApi(apiPath)
      .then((d) => setShows(d.shows || []))
      .catch(() => setShows([]));
  }, [apiPath]);

  const setTheaterFilter = (theaterId) => {
    if (!theaterId) {
      setSearchParams({});
    } else {
      setSearchParams({ theater: theaterId });
    }
  };

  if (shows === null) return <Loading />;

  return (
    <div className="pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="150px" left="0px" />
      <BlurCircle bottom="50px" right="50px" />

      <SmartBookBar />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 my-4">
        <h1 className="text-lg font-medium">Now Showing</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTheaterFilter("")}
            className={`px-3 py-1.5 rounded-md border transition cursor-pointer ${
              !activeTheater
                ? "bg-[#F84565] border-[#F84565] text-white font-medium"
                : "border-white/15 text-gray-300 hover:border-white/30"
            }`}
          >
            All Cinemas
          </button>
          {THEATERS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheaterFilter(t.id)}
              className={`px-3 py-1.5 rounded-md border transition cursor-pointer ${
                activeTheater === t.id
                  ? "bg-[#F84565] border-[#F84565] text-white font-medium"
                  : "border-white/15 text-gray-300 hover:border-white/30"
              }`}
            >
              {t.city} · {t.shortName}
            </button>
          ))}
        </div>
      </div>

      {shows.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-10 mt-6">
          {shows.map((movie) => (
            <MovieCard
              movie={movie}
              theaterId={activeTheater}
              key={movie._id}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <h2 className="text-xl font-semibold">
            No movies scheduled at this cinema yet.
          </h2>
          {activeTheater && (
            <button
              type="button"
              onClick={() => setTheaterFilter("")}
              className="mt-4 px-5 py-2 text-xs bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer"
            >
              View All Cinemas
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default Movies;
