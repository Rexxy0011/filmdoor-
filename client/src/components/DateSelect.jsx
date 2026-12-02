import React, { useEffect, useMemo, useRef, useState } from "react";
import BlurCircle from "./BlurCircle";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";

function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const DateSelect = ({
  dateTime = {},
  theaters = [],
  initialTheater = "",
  id,
}) => {
  const defaultTheater =
    theaters.find((t) => t.id === initialTheater)?.id || theaters[0]?.id || "";
  const [selectedTheater, setSelectedTheater] = useState(defaultTheater);

  useEffect(() => {
    setSelectedTheater(defaultTheater);
  }, [defaultTheater]);

  const dates = useMemo(() => {
    const allDates = Object.keys(dateTime).sort();
    if (!selectedTheater) return allDates;
    return allDates.filter((d) =>
      (dateTime[d] || []).some((s) => s.theaterId === selectedTheater)
    );
  }, [dateTime, selectedTheater]);

  const [selected, setSelected] = useState(dates[0] || null);
  const scrollerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!dates.includes(selected)) {
      setSelected(dates[0] || null);
    }
  }, [dates, selected]);

  const onBookHandler = () => {
    if (!selected) {
      return toast("Please select a date");
    }
    const qs = selectedTheater
      ? `?theater=${encodeURIComponent(selectedTheater)}`
      : "";
    navigate(`/movies/${id}/${selected}${qs}`);
    scrollTo(0, 0);
  };

  const scrollDates = (delta) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div id="dateSelect" className="pt-24 px-6 md:px-16 lg:px-40">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-10 relative p-8 bg-[#F84565]/10 border border-[#F84565]/20 rounded-lg">
        <BlurCircle top="-100px" left="-100px" />
        <BlurCircle top="100px" right="0px" />

        <div className="w-full md:w-auto space-y-5">
          {theaters.length > 0 && (
            <div>
              <p className="text-white font-medium text-base mb-3">
                Choose Cinema
              </p>
              <div className="flex flex-wrap gap-2">
                {theaters.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTheater(t.id)}
                    className={`px-3 py-1.5 rounded-md text-xs border transition cursor-pointer ${
                      selectedTheater === t.id
                        ? "bg-[#F84565] border-[#F84565] text-white font-medium"
                        : "border-[#F84565]/50 text-gray-200 hover:bg-[#F84565]/20"
                    }`}
                  >
                    {t.city} · {t.shortName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-white font-medium text-base">Choose Date</p>
            {dates.length === 0 ? (
              <p className="text-sm text-gray-400 mt-4">
                No upcoming showtimes scheduled yet.
              </p>
            ) : (
              <div className="flex items-center gap-4 text-sm mt-4">
                <button
                  type="button"
                  aria-label="Scroll dates left"
                  onClick={() => scrollDates(-180)}
                  className="p-1 text-white hover:text-[#F84565] transition cursor-pointer"
                >
                  <ChevronLeftIcon width={24} />
                </button>
                <div
                  ref={scrollerRef}
                  className="flex items-center gap-3 overflow-x-auto no-scrollbar max-w-xs sm:max-w-md md:max-w-lg"
                >
                  {dates.map((date) => {
                    const dt = parseLocalDate(date);
                    return (
                      <button
                        type="button"
                        onClick={() => setSelected(date)}
                        key={date}
                        className={`flex-shrink-0 flex flex-col items-center justify-center h-14 w-14 rounded cursor-pointer transition ${
                          selected === date
                            ? "bg-[#F84565] text-white"
                            : "border border-[#F84565]/70 text-white hover:bg-[#F84565]/20"
                        }`}
                      >
                        <span>{dt.getDate()}</span>
                        <span>
                          {dt.toLocaleDateString("en-GB", { month: "short" })}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label="Scroll dates right"
                  onClick={() => scrollDates(180)}
                  className="p-1 text-white hover:text-[#F84565] transition cursor-pointer"
                >
                  <ChevronRightIcon width={24} />
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          onClick={onBookHandler}
          disabled={dates.length === 0}
          className="bg-[#F84565] text-white px-8 py-2.5 mt-2 md:mt-0 rounded hover:bg-[#e03f5d] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Book Now
        </button>
      </div>
    </div>
  );
};

export default DateSelect;
