import React, { useEffect, useState } from "react";
import { CalendarIcon, StarIcon } from "lucide-react";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import { getCachedPublicApi, publicApi } from "../lib/api";

const Releases = () => {
  const [movies, setMovies] = useState(
    () => getCachedPublicApi("/api/shows/upcoming")?.movies ?? null
  );
  const [error, setError] = useState(null);

  useEffect(() => {
    const cached = getCachedPublicApi("/api/shows/upcoming");
    if (cached) {
      setMovies(cached.movies || []);
      return;
    }
    publicApi("/api/shows/upcoming")
      .then((d) => setMovies(d.movies || []))
      .catch((e) => {
        setError(e.message || "Could not load upcoming releases");
        setMovies([]);
      });
  }, []);

  if (movies === null) return <Loading />;

  return (
    <div className="relative pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="120px" left="0px" />
      <BlurCircle bottom="50px" right="50px" />

      <div className="mb-8">
        <h1 className="text-2xl font-semibold">Upcoming Releases</h1>
        <p className="text-sm text-gray-400 mt-1">
          Movies coming soon to FilmDoor theaters
        </p>
      </div>

      {error && (
        <p className="text-sm text-red-400 mb-6">{error}</p>
      )}

      {movies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24">
          <p className="text-xl text-gray-400">No upcoming releases found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {movies.map((m) => (
            <div
              key={m._id}
              className="flex flex-col bg-gray-800/80 border border-gray-700/60 rounded-2xl overflow-hidden hover:-translate-y-1 transition duration-300"
            >
              <img
                src={m.poster_path || m.backdrop_path}
                alt={m.title}
                className="w-full aspect-[2/3] object-cover bg-gray-900"
              />
              <div className="p-4 flex flex-col flex-1">
                <p className="font-semibold truncate">{m.title}</p>
                <div className="flex items-center justify-between text-xs text-gray-400 mt-2">
                  <span className="flex items-center gap-1">
                    <CalendarIcon className="w-3.5 h-3.5 text-[#F84565]" />
                    {m.release_date || "TBA"}
                  </span>
                  <span className="flex items-center gap-1">
                    <StarIcon className="w-3.5 h-3.5 text-[#F84565] fill-[#F84565]" />
                    {Number(m.vote_average || 0).toFixed(1)}
                  </span>
                </div>
                {m.overview && (
                  <p className="text-xs text-gray-400 mt-3 line-clamp-3">
                    {m.overview}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Releases;
