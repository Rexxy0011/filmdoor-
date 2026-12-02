import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPinIcon, FilmIcon, ArrowRightIcon, TicketIcon } from "lucide-react";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import { publicApi } from "../lib/api";

const THEATERS = [
  {
    id: "leicester-square",
    name: "FilmDoor Leicester Square",
    address: "24 Leicester Square, London WC2H 7NA",
    formats: ["IMAX Laser", "Dolby Atmos", "Recliner Seating"],
    screens: 8,
    fromPrice: "£14.50",
  },
  {
    id: "deansgate-manchester",
    name: "FilmDoor Deansgate",
    address: "108 Deansgate, Manchester M3 2GQ",
    formats: ["4DX", "Standard Digital", "VIP Lounge"],
    screens: 6,
    fromPrice: "£10.50",
  },
  {
    id: "lothian-edinburgh",
    name: "FilmDoor Lothian Road",
    address: "76 Lothian Road, Edinburgh EH3 9BZ",
    formats: ["Dolby Vision", "Boutique Sofas", "Reserved Seating"],
    screens: 5,
    fromPrice: "£11.00",
  },
];

const Theater = () => {
  const navigate = useNavigate();
  const [shows, setShows] = useState(null);

  useEffect(() => {
    publicApi("/api/shows")
      .then((d) => setShows(d.shows || []))
      .catch(() => setShows([]));
  }, []);

  if (shows === null) return <Loading />;

  return (
    <div className="relative pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="100px" left="0px" />
      <BlurCircle bottom="40px" right="40px" />

      <div className="mb-10">
        <h1 className="text-2xl font-semibold">Our UK Cinemas</h1>
        <p className="text-sm text-gray-400 mt-1">
          Explore FilmDoor locations across the UK and jump straight into live showtimes
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
        {THEATERS.map((t) => (
          <div
            key={t.id}
            className="bg-[#F84565]/[0.06] border border-[#F84565]/20 rounded-xl p-6 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-lg font-semibold">{t.name}</h2>
              <p className="flex items-center gap-1.5 text-sm text-gray-400 mt-2">
                <MapPinIcon className="w-4 h-4 text-[#F84565] flex-shrink-0" />
                {t.address}
              </p>
              <p className="flex items-center gap-1.5 text-sm text-gray-400 mt-1">
                <FilmIcon className="w-4 h-4 text-[#F84565] flex-shrink-0" />
                {t.screens} Screens • 90 Seats per Hall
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
              onClick={() => {
                navigate("/movies");
                scrollTo(0, 0);
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#F84565] hover:text-[#D63854] font-medium cursor-pointer"
            >
              Browse Showtimes
              <ArrowRightIcon className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4">
          Now Playing Across All Locations
        </h2>
        {shows.length === 0 ? (
          <p className="text-gray-400 text-sm">
            No active shows scheduled yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shows.map((m) => (
              <button
                key={m._id}
                onClick={() => {
                  navigate(`/movies/${m._id}`);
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
                    {(m.genres || []).map((g) => g.name).join(" • ")}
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
