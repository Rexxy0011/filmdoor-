import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  StarIcon,
} from "lucide-react";
import { publicApi } from "../lib/api";
import { dateFormat } from "../lib/dateFormat";
import { formatPrice } from "../lib/formatPrice";

const ZONE_LABELS = {
  front: "Front Saver",
  center: "Standard",
  back: "VIP Recliner",
};

const EXAMPLES = [
  "Horror or thriller tonight in London for 2, back seats",
  "Family movie tomorrow afternoon in Manchester under £40",
  "Highest rated sci-fi or action in Edinburgh, center seats",
];

const SmartBookBar = ({ compact = false, onNavigate }) => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const runSearch = async (text) => {
    const q = (text ?? prompt).trim();
    if (!q) return;
    setPrompt(q);
    setLoading(true);
    setError(null);
    try {
      const data = await publicApi("/api/ai/recommend", {
        method: "POST",
        body: { query: q },
      });
      setResult(data);
    } catch (e) {
      setError(e.message || "Could not find matching showtimes");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch();
  };

  const goBook = (url) => {
    onNavigate?.();
    navigate(url);
    scrollTo(0, 0);
  };

  return (
    <div
      className={
        compact
          ? "space-y-4"
          : "mb-12 p-5 sm:p-6 rounded-xl bg-white/[0.03] border border-white/10"
      }
    >
      {!compact && (
        <div className="mb-3">
          <p className="text-base font-medium text-white">Quick Find</p>
          <p className="text-xs text-gray-400 mt-0.5">
            Type a genre, budget, time, or group size to find open showtimes.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 flex items-center gap-2.5 bg-[#121216] border border-gray-700 focus-within:border-[#F84565] rounded-lg px-3.5 py-2.5 transition">
          <SearchIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Thriller tonight for 3 under £45, back seats"
            className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="px-5 py-2.5 text-sm font-medium bg-[#F84565] hover:bg-[#D63854] text-white rounded-lg cursor-pointer transition disabled:opacity-50"
        >
          {loading ? "Finding..." : "Find Seats"}
        </button>
      </form>

      <div className="flex flex-wrap gap-2 mt-3">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => runSearch(ex)}
            className="text-xs text-gray-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 px-3 py-1 rounded-md transition cursor-pointer text-left"
          >
            {ex}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-400 mt-3">{error}</p>}

      {result && (
        <div className="mt-5 space-y-3">
          {result.picks?.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#141418] border border-gray-800 text-sm text-gray-300">
              <p>{result.summary || "No matching upcoming showtimes found."}</p>
              <p className="text-xs text-gray-500 mt-1.5">
                Try searching by genre, movie title, budget, time, or one of our
                cinemas in London, Manchester, or Edinburgh.
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-gray-300">{result.summary}</p>
              <div className="grid grid-cols-1 gap-3">
                {result.picks.map((pick) => (
                  <div
                    key={pick.showId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-lg bg-[#141418] border border-gray-800 hover:border-gray-600 transition"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <img
                        src={pick.poster_path || pick.backdrop_path}
                        alt={pick.title}
                        className="w-14 h-20 object-cover rounded flex-shrink-0 bg-gray-900"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm text-white truncate">
                            {pick.title}
                          </p>
                          {pick.voteAverage > 0 && (
                            <span className="flex items-center gap-1 text-xs text-gray-300">
                              <StarIcon className="w-3 h-3 text-[#F84565] fill-[#F84565]" />
                              {Number(pick.voteAverage).toFixed(1)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-300 mt-1">
                          {pick.reason}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400 mt-1.5">
                          {pick.theaterName && (
                            <span className="flex items-center gap-1 text-gray-300">
                              <MapPinIcon className="w-3 h-3 text-[#F84565]" />
                              {pick.theaterName}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <ClockIcon className="w-3 h-3" />
                            {dateFormat(pick.showDateTime)}
                          </span>
                          <span>
                            {pick.partySize ? (
                              <>
                                Est. {currency}
                                {formatPrice(pick.estimatedTotal)} (
                                {pick.partySize}{" "}
                                {pick.partySize === 1 ? "seat" : "seats"}
                                {pick.zone && ZONE_LABELS[pick.zone]
                                  ? `, ${ZONE_LABELS[pick.zone]}`
                                  : ""}
                                )
                              </>
                            ) : (
                              <>
                                {currency}
                                {formatPrice(pick.unitPrice ?? pick.showPrice)} /
                                seat
                                {pick.zone && ZONE_LABELS[pick.zone]
                                  ? ` (${ZONE_LABELS[pick.zone]})`
                                  : ""}
                              </>
                            )}
                          </span>
                          <span>{pick.availableCount} open</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => goBook(pick.bookingUrl)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer transition flex-shrink-0"
                    >
                      Pick Seats
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default SmartBookBar;
