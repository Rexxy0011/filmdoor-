import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPinIcon, FilmIcon, ArrowRightIcon, TicketIcon } from "lucide-react";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import { getCachedPublicApi, publicApi } from "../lib/api";
import { THEATERS } from "../lib/theaters";

const Theater = () => {
  const navigate = useNavigate();
  const [selectedTheater, setSelectedTheater] = useState("");
  const apiPath = selectedTheater
    ? `/api/shows?theater=${encodeURIComponent(selectedTheater)}`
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

  if (shows === null) return <Loading />;

  const activeVenue = THEATERS.find((t) => t.id === selectedTheater);

  return (
    <div className="relative pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="100px" left="0px" />
      <BlurCircle bottom="40px" right="40px" />

      <div className="mb-10">
        <h1 className="text-2xl font-semibold">Our UK Cinemas</h1>
        <p className="text-sm text-gray-400 mt-1">
          Choose a FilmDoor cinema to browse live showtimes and regional ticket
          pricing.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
        {THEATERS.map((t) => {
          const isSelected = selectedTheater === t.id;
          return (
            <div
              key={t.id}
              onClick={() =>
                setSelectedTheater((prev) => (prev === t.id ? "" : t.id))
              }
              className={`rounded-xl p-6 flex flex-col justify-between gap-4 cursor-pointer transition border ${
                isSelected
                  ? "bg-[#F84565]/15 border-[#F84565]"
                  : "bg-[#F84565]/[0.06] border-[#F84565]/20 hover:border-[#F84565]/50"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{t.name}</h2>
                  <span className="text-[11px] uppercase tracking-wider text-gray-400">
                    {t.city}
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-sm text-gray-400 mt-2">
                  <MapPinIcon className="w-4 h-4 text-[#F84565] flex-shrink-0" />
                  {t.address}
                </p>
                <p className="flex items-center gap-1.5 text-sm text-gray-400 mt-1">
                  <FilmIcon className="w-4 h-4 text-[#F84565] flex-shrink-0" />
                  {t.screens} Screens · 90 Seats per Hall
                </p>
                <p className="flex items-center gap-1.5 text-sm text-gray-300 mt-1">
                  <TicketIcon className="w-4 h-4 text-[#F84565] flex-shrink-0" />
                  Tickets from {t.fromPrice}
                </p>
                <div className="flex flex-wrap gap-2 mt-4">
                  {t.formats.map((f) => (
                    <span
                      key={f}
                      className="text-xs bg-white/10 text-gray-200 px-2.5 py-1 rounded-full"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/movies?theater=${encodeURIComponent(t.id)}`);
                  scrollTo(0, 0);
                }}
                className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#F84565] hover:text-[#D63854] font-medium cursor-pointer"
              >
                Browse Showtimes
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold">
            {activeVenue
              ? `Now Playing at ${activeVenue.name}`
              : "Now Playing Across All Locations"}
          </h2>
          {activeVenue && (
            <button
              type="button"
              onClick={() => setSelectedTheater("")}
              className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
            >
              Show all cinemas
            </button>
          )}
        </div>
        {shows.length === 0 ? (
          <p className="text-gray-400 text-sm">
            No active shows scheduled at this cinema yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shows.map((m) => (
              <button
                key={m._id}
                onClick={() => {
                  const qs = selectedTheater
                    ? `?theater=${encodeURIComponent(selectedTheater)}`
                    : "";
                  navigate(`/movies/${m._id}${qs}`);
                  scrollTo(0, 0);
                }}
                className="flex items-center gap-4 p-3 rounded-xl bg-gray-800/70 hover:bg-gray-800 border border-gray-700/60 transition text-left cursor-pointer"
              >
                <img
                  src={m.poster_path || m.backdrop_path}
                  alt={m.title}
                  className="w-16 h-24 object-cover rounded-lg bg-gray-900 flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{m.title}</p>
                  <p className="text-xs text-gray-400 mt-1 truncate">
                    {(m.genres || []).map((g) => g.name).join(" · ")}
                  </p>
                  <span className="inline-block mt-3 text-xs bg-[#F84565] text-white px-3 py-1 rounded-full">
                    Select Showtime
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Theater;
