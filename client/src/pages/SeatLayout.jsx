import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { assets } from "../assets/assets";
import {
  ArrowRightIcon,
  ClockIcon,
  BellIcon,
  BellOffIcon,
  RadioIcon,
} from "lucide-react";
import isoTimeFormat from "../lib/isoTimeFormat";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import ModernSelect from "../components/ModernSelect";
import toast from "react-hot-toast";
import { API_BASE, getCachedPublicApi, publicApi, useApi } from "../lib/api";
import { findBestSeats } from "../lib/seatPicker";
import { formatPrice } from "../lib/formatPrice";
import {
  calculateSeatsTotal,
  getSeatPrice,
  getSeatTier,
  getTierPrice,
} from "../lib/seatPricing";
import { useAuth, useClerk } from "@clerk/clerk-react";

const groupRows = [
  ["A", "B"],
  ["C", "D"],
  ["E", "F"],
  ["G", "H"],
  ["I", "J"],
];

function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const SeatLayout = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const { id, date } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const api = useApi();

  const initialShowId = searchParams.get("showId");
  const initialTheaterParam = searchParams.get("theater") || "";
  const initialAutoPick = Number(searchParams.get("autoPick")) || 0;
  const initialZoneParam = searchParams.get("zone");
  const validDeepLinkZone = ["center", "back", "front"].includes(
    initialZoneParam
  )
    ? initialZoneParam
    : "";

  const cachedShow = getCachedPublicApi(`/api/shows/${id}`);
  const [show, setShow] = useState(cachedShow);
  const [loading, setLoading] = useState(!cachedShow);
  const [error, setError] = useState(null);
  const [selectedTheater, setSelectedTheater] = useState(initialTheaterParam);
  const [selectedTime, setSelectedTime] = useState(null);
  const [occupiedSeats, setOccupiedSeats] = useState({});
  const [availableCount, setAvailableCount] = useState(90);
  const [showPrice, setShowPrice] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  // Smart Auto-Picker controls (only auto-pick on arrival when both count and tier were specified)
  const hasDeepLinkCount = initialAutoPick >= 1 && initialAutoPick <= 5;
  const [partySize, setPartySize] = useState(
    hasDeepLinkCount ? String(initialAutoPick) : ""
  );
  const [zone, setZone] = useState(validDeepLinkZone);
  const pendingAutoPickRef = useRef(
    hasDeepLinkCount && validDeepLinkZone
      ? { count: initialAutoPick, zone: validDeepLinkZone }
      : null
  );

  // Waitlist state
  const [onWaitlist, setOnWaitlist] = useState(false);
  const [waitlistBusy, setWaitlistBusy] = useState(false);

  useEffect(() => {
    const hit = getCachedPublicApi(`/api/shows/${id}`);
    if (hit) {
      setShow(hit);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    publicApi(`/api/shows/${id}`)
      .then((d) => setShow(d))
      .catch((e) => {
        setShow(null);
        setError(e.message || "Show not found");
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!show) return;
    const allDayTimes = show.dateTime?.[date] || [];
    const matchedById = initialShowId
      ? allDayTimes.find((t) => t.showId === initialShowId)
      : null;

    if (matchedById) {
      setSelectedTheater(matchedById.theaterId);
      setSelectedTime(matchedById);
      return;
    }

    const availableTheaters = show.theaters || [];
    const nextTheater =
      availableTheaters.find((t) => t.id === initialTheaterParam)?.id ||
      availableTheaters.find((t) => t.id === selectedTheater)?.id ||
      availableTheaters[0]?.id ||
      "";

    if (nextTheater !== selectedTheater) {
      setSelectedTheater(nextTheater);
    }

    const filteredTimes = nextTheater
      ? allDayTimes.filter((t) => t.theaterId === nextTheater)
      : allDayTimes;
    setSelectedTime(filteredTimes[0] || null);
  }, [show, date, initialShowId, initialTheaterParam, selectedTheater]);

  // Live SSE subscription backed by Firestore onSnapshot (with initial REST fallback)
  useEffect(() => {
    const showId = selectedTime?.showId;
    if (!showId) {
      setOccupiedSeats({});
      setShowPrice(null);
      setAvailableCount(90);
      setLiveConnected(false);
      return;
    }

    const applySeatUpdate = (data) => {
      const nextOccupied = data.occupiedSeats || {};
      setOccupiedSeats(nextOccupied);
      if (typeof data.availableCount === "number") {
        setAvailableCount(data.availableCount);
      } else {
        setAvailableCount(Math.max(0, 90 - Object.keys(nextOccupied).length));
      }
      if (data.showPrice != null) setShowPrice(data.showPrice);

      // Auto-pick once if arriving from Smart Book Concierge deep link
      if (pendingAutoPickRef.current) {
        const { count, zone: targetZone } = pendingAutoPickRef.current;
        pendingAutoPickRef.current = null;
        const picked = findBestSeats(nextOccupied, count, targetZone);
        if (picked) {
          setSelectedSeats(picked);
          toast.success(`Pre-picked best seats: ${picked.join(", ")}`);
          return;
        }
      }

      // Deselect any seat that someone else just locked or booked
      setSelectedSeats((prev) => {
        const stolen = prev.filter((s) => !!nextOccupied[s]);
        if (stolen.length) {
          toast(`Seat ${stolen.join(", ")} was just taken`);
          return prev.filter((s) => !nextOccupied[s]);
        }
        return prev;
      });
    };

    publicApi(`/api/shows/seats/${showId}`)
      .then(applySeatUpdate)
      .catch(() => {});

    let sseOpen = false;
    const poll = setInterval(() => {
      if (sseOpen) return;
      publicApi(`/api/shows/seats/${showId}`)
        .then(applySeatUpdate)
        .catch(() => {});
    }, 15000);

    const es = new EventSource(`${API_BASE}/api/shows/seats/${showId}/stream`);
    es.onopen = () => {
      sseOpen = true;
      setLiveConnected(true);
    };
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (!parsed.error) applySeatUpdate(parsed);
      } catch {
        // ignore malformed ping
      }
    };
    es.onerror = () => {
      sseOpen = false;
      setLiveConnected(false);
    };

    return () => {
      clearInterval(poll);
      es.close();
      setLiveConnected(false);
    };
  }, [selectedTime?.showId]);

  useEffect(() => {
    const showId = selectedTime?.showId;
    if (!showId || !isSignedIn) {
      setOnWaitlist(false);
      return;
    }
    api(`/api/shows/${showId}/waitlist`)
      .then((d) => setOnWaitlist(!!d.onWaitlist))
      .catch(() => setOnWaitlist(false));
  }, [selectedTime?.showId, isSignedIn, api]);

  const handleSeatClick = (seatId) => {
    if (!selectedTime) return toast("Please select a time first");
    const entry = occupiedSeats[seatId];
    if (entry) {
      return toast(
        entry.status === "held"
          ? "Seat is temporarily held by another customer"
          : "Seat already booked"
      );
    }
    if (!selectedSeats.includes(seatId) && selectedSeats.length >= 5) {
      return toast("You can only select up to 5 seats");
    }
    setSelectedSeats((prev) =>
      prev.includes(seatId)
        ? prev.filter((s) => s !== seatId)
        : [...prev, seatId]
    );
  };

  const handleAutoPick = () => {
    if (!selectedTime) return toast("Select a showtime first");
    const count = Number(partySize);
    if (!count) return toast("Select how many seats you need");
    if (!zone) return toast("Select a seat tier first");
    const picked = findBestSeats(occupiedSeats, count, zone);
    if (!picked) {
      const tierName =
        zone === "front"
          ? "Front Saver"
          : zone === "back"
          ? "VIP Recliner"
          : "Standard";
      return toast.error(
        `No ${count} seats together left in ${tierName}. Try another tier or join the waitlist.`
      );
    }
    setSelectedSeats(picked);
    toast.success(`Auto-picked best seats: ${picked.join(", ")}`);
  };

  const toggleWaitlist = async () => {
    if (!isSignedIn) return openSignIn();
    if (!selectedTime?.showId) return;
    setWaitlistBusy(true);
    try {
      const method = onWaitlist ? "DELETE" : "POST";
      const d = await api(`/api/shows/${selectedTime.showId}/waitlist`, {
        method,
      });
      setOnWaitlist(!!d.onWaitlist);
      toast.success(
        d.onWaitlist
          ? "You're on the waitlist! We'll email you the instant seats open."
          : "Removed from waitlist"
      );
    } catch (e) {
      toast.error(e.message || "Waitlist update failed");
    } finally {
      setWaitlistBusy(false);
    }
  };

  const checkout = async () => {
    if (!selectedTime) return toast("Select a time");
    if (!selectedSeats.length) return toast("Select at least one seat");
    if (!isSignedIn) return openSignIn();
    setSubmitting(true);
    try {
      const { url } = await api("/api/bookings", {
        method: "POST",
        body: { showId: selectedTime.showId, selectedSeats },
      });
      window.location.href = url;
    } catch (e) {
      toast.error(e.message || "Booking failed");
      setSelectedSeats([]);
      setSubmitting(false);
    }
  };

  const renderSeats = (row, count = 9) => {
    const isVipRow = row === "I" || row === "J";
    return (
      <div key={row} className="flex gap-2 mt-2">
        <div className="flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2">
          {Array.from({ length: count }, (_, i) => {
            const seatId = `${row}${i + 1}`;
            const entry = occupiedSeats[seatId];
            const isHeld = entry?.status === "held";
            const taken = !!entry;
            const selected = selectedSeats.includes(seatId);
            const tier = getSeatTier(seatId);
            const seatPriceLabel =
              showPrice != null
                ? `, ${currency}${formatPrice(getSeatPrice(seatId, showPrice))}`
                : "";
            return (
              <button
                key={seatId}
                disabled={taken}
                title={
                  isHeld
                    ? "Held temporarily in checkout"
                    : taken
                    ? "Booked"
                    : `${seatId} (${tier.label}${seatPriceLabel})`
                }
                onClick={() => handleSeatClick(seatId)}
                className={`h-8 w-8 flex-shrink-0 rounded border cursor-pointer transition ${
                  selected
                    ? "bg-[#F84565] border-[#F84565] text-white"
                    : isHeld
                    ? "bg-amber-500/30 border-amber-400/60 text-amber-200 cursor-not-allowed"
                    : taken
                    ? "bg-gray-600 border-gray-600 text-gray-400 cursor-not-allowed"
                    : isVipRow
                    ? "border-[#D4AF37]/60 text-amber-100/90 hover:bg-[#D4AF37]/20"
                    : "border-[#F84565]/60 hover:bg-[#F84565]/30"
                }`}
              >
                {seatId}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  if (loading) return <Loading />;

  if (error || !show) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 px-6 text-center">
        <h1 className="text-3xl font-bold">{error || "Show not found"}</h1>
        <button
          onClick={() => navigate("/movies")}
          className="px-6 py-2.5 text-sm bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer transition"
        >
          Back to Movies
        </button>
      </div>
    );
  }

  const theaters = show.theaters || [];
  const activeTheater = theaters.find((t) => t.id === selectedTheater) || null;
  const availableDates = Object.keys(show.dateTime || {})
    .sort()
    .filter((d) =>
      selectedTheater
        ? (show.dateTime[d] || []).some((s) => s.theaterId === selectedTheater)
        : true
    );
  const dayTimes = (show.dateTime?.[date] || []).filter((item) =>
    selectedTheater ? item.theaterId === selectedTheater : true
  );

  const totalAmount =
    showPrice != null ? calculateSeatsTotal(selectedSeats, showPrice) : null;
  const frontPrice =
    showPrice != null ? getTierPrice("front", showPrice) : null;
  const standardPrice =
    showPrice != null ? getTierPrice("standard", showPrice) : null;
  const vipPrice = showPrice != null ? getTierPrice("vip", showPrice) : null;

  const handleDateChange = (nextDate) => {
    if (nextDate === date) return;
    pendingAutoPickRef.current = null;
    setSelectedSeats([]);
    const qs = selectedTheater
      ? `?theater=${encodeURIComponent(selectedTheater)}`
      : "";
    navigate(`/movies/${id}/${nextDate}${qs}`);
  };

  const handleTheaterChange = (nextTheaterId) => {
    if (nextTheaterId === selectedTheater) return;
    pendingAutoPickRef.current = null;
    setSelectedSeats([]);
    setSelectedTheater(nextTheaterId);
    const hasCurrentDate = (show.dateTime?.[date] || []).some(
      (s) => s.theaterId === nextTheaterId
    );
    const targetDate = hasCurrentDate
      ? date
      : Object.keys(show.dateTime || {})
          .sort()
          .find((d) =>
            (show.dateTime[d] || []).some((s) => s.theaterId === nextTheaterId)
          ) || date;
    navigate(
      `/movies/${id}/${targetDate}?theater=${encodeURIComponent(nextTheaterId)}`
    );
  };

  return (
    <div className="flex flex-col md:flex-row px-6 md:px-16 lg:px-40 pt-28 pb-16 md:pt-32">
      {/* Left sidebar: Cinema, Date, Timings, Price Summary, Waitlist */}
      <div className="md:w-1/3 mb-10 md:mb-0 md:pr-10 space-y-5">
        <div className="w-72 mx-auto p-6 bg-[#F84565]/10 border border-[#F84565]/20 rounded-lg">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-gray-400 truncate max-w-[170px]">
              {show.movie?.title}
            </p>
            {selectedTime && (
              <span
                className={`flex items-center gap-1 text-[11px] font-medium ${
                  liveConnected ? "text-emerald-400" : "text-gray-400"
                }`}
              >
                <RadioIcon className="w-3 h-3 animate-pulse" />
                {liveConnected ? "Live" : "Sync"}
              </span>
            )}
          </div>

          {theaters.length > 0 && (
            <div className="mb-4">
              <p className="text-[11px] uppercase tracking-wider text-gray-400 mb-1.5">
                Cinema
              </p>
              <ModernSelect
                fullWidth
                value={selectedTheater}
                onChange={handleTheaterChange}
                placeholder="Select cinema"
                options={theaters.map((t) => ({
                  value: t.id,
                  label: `${t.city} · ${t.shortName}`,
                  sublabel: t.address,
                }))}
              />
              {activeTheater?.address && (
                <p className="text-[11px] text-gray-400 mt-1.5 leading-snug">
                  {activeTheater.address}
                </p>
              )}
            </div>
          )}

          {availableDates.length > 0 && (
            <div className="mb-5">
              <p className="text-[11px] uppercase tracking-wider text-gray-400 mb-2">
                Date
              </p>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {availableDates.map((d) => {
                  const dt = parseLocalDate(d);
                  const active = d === date;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDateChange(d)}
                      className={`flex-shrink-0 flex flex-col items-center justify-center px-2.5 py-1.5 rounded-md text-xs cursor-pointer transition ${
                        active
                          ? "bg-[#F84565] text-white font-medium"
                          : "border border-[#F84565]/30 text-gray-300 hover:bg-[#F84565]/20"
                      }`}
                    >
                      <span className="text-[10px] opacity-80">
                        {dt.toLocaleDateString("en-GB", { weekday: "short" })}
                      </span>
                      <span>
                        {dt.getDate()}{" "}
                        {dt.toLocaleDateString("en-GB", { month: "short" })}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-lg font-semibold text-white mb-4">
            Available Timings
          </p>
          <div className="space-y-1">
            {dayTimes.map((item) => (
              <div
                key={item.showId}
                onClick={() => {
                  setSelectedTime(item);
                  setSelectedSeats([]);
                }}
                className={`flex items-center justify-between gap-2 px-4 py-2 rounded-md cursor-pointer transition ${
                  selectedTime?.showId === item.showId
                    ? "bg-[#F84565] text-white"
                    : "hover:bg-[#D63854]/20"
                }`}
              >
                <span className="flex items-center gap-2">
                  <ClockIcon className="w-4 h-4" />
                  <span className="text-sm">{isoTimeFormat(item.time)}</span>
                </span>
                {item.screen && (
                  <span className="text-[11px] opacity-75">{item.screen}</span>
                )}
              </div>
            ))}
            {!dayTimes.length && (
              <p className="text-sm text-gray-400">
                No times for this cinema on this date.
              </p>
            )}
          </div>

          {showPrice != null && (
            <div className="mt-6 pt-4 border-t border-[#F84565]/20 text-sm space-y-1.5">
              <div className="flex justify-between text-gray-300">
                <span>Available Seats</span>
                <span>{availableCount} / 90</span>
              </div>
              <div className="pt-1 space-y-1 text-xs text-gray-400">
                <div className="flex justify-between">
                  <span>Front Saver (A, B)</span>
                  <span className="text-gray-200">
                    {currency}
                    {formatPrice(frontPrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Standard (C to H)</span>
                  <span className="text-gray-200">
                    {currency}
                    {formatPrice(standardPrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-200/90">VIP Recliner (I, J)</span>
                  <span className="text-amber-200/90">
                    {currency}
                    {formatPrice(vipPrice)}
                  </span>
                </div>
              </div>
              <div className="flex justify-between text-gray-300 pt-2 border-t border-white/10">
                <span>Selected ({selectedSeats.length})</span>
                <span className="truncate max-w-[140px]">
                  {selectedSeats.length ? selectedSeats.join(", ") : "None"}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-white pt-0.5">
                <span>Total</span>
                <span>
                  {currency}
                  {formatPrice(totalAmount)}
                </span>
              </div>
            </div>
          )}

          {selectedTime && (
            <div className="mt-5 pt-4 border-t border-[#F84565]/20">
              <button
                type="button"
                disabled={waitlistBusy}
                onClick={toggleWaitlist}
                className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium cursor-pointer transition ${
                  onWaitlist
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-white/10 hover:bg-white/15 text-gray-200 border border-white/15"
                }`}
              >
                {onWaitlist ? (
                  <>
                    <BellOffIcon className="w-3.5 h-3.5" />
                    On Waitlist (Click to Leave)
                  </>
                ) : (
                  <>
                    <BellIcon className="w-3.5 h-3.5 text-[#F84565]" />
                    {availableCount === 0
                      ? "Sold Out. Join Waitlist"
                      : "Alert Me If Better Seats Open"}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right side: Smart Auto-Picker + Live Seat Grid */}
      <div className="relative flex-1 flex flex-col items-center max-md:mt-6">
        <BlurCircle top="-100px" left="-100px" />
        <BlurCircle bottom="0px" right="0px" />

        <h1 className="text-2xl font-semibold mb-4">Select your seat</h1>

        {/* Smart Best Seats Auto-Picker */}
        {selectedTime && availableCount > 0 && (
          <div className="w-full max-w-xl mb-6 p-4 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-gray-200 mr-1">Best Seats</span>
              <ModernSelect
                value={partySize}
                onChange={setPartySize}
                placeholder="Select seats"
                options={[1, 2, 3, 4, 5].map((n) => ({
                  value: String(n),
                  label: `${n} ${n === 1 ? "Seat" : "Seats"}`,
                }))}
              />
              <ModernSelect
                value={zone}
                onChange={setZone}
                placeholder="Select tier"
                options={[
                  {
                    value: "front",
                    label: "Front Saver",
                    sublabel: "Rows A, B",
                    meta:
                      frontPrice != null
                        ? `${currency}${formatPrice(frontPrice)}`
                        : null,
                  },
                  {
                    value: "center",
                    label: "Standard",
                    sublabel: "Rows C to H",
                    meta:
                      standardPrice != null
                        ? `${currency}${formatPrice(standardPrice)}`
                        : null,
                  },
                  {
                    value: "back",
                    label: "VIP Recliner",
                    sublabel: "Rows I, J",
                    accent: "vip",
                    meta:
                      vipPrice != null
                        ? `${currency}${formatPrice(vipPrice)}`
                        : null,
                  },
                ]}
              />
            </div>
            <button
              type="button"
              disabled={!partySize || !zone}
              onClick={handleAutoPick}
              className="px-4 py-2 text-xs font-medium bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Auto-Pick Best Seats
            </button>
          </div>
        )}

        <img src={assets.screenImage} alt="screen" />
        <p className="text-gray-400 text-sm mb-4">SCREEN SIDE</p>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-gray-300 mb-6">
          <span className="flex items-center gap-2">
            <span className="inline-block w-4 h-4 rounded border border-[#F84565]/60" />
            Standard
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-4 h-4 rounded border border-[#D4AF37]/60" />
            VIP
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-4 h-4 rounded bg-[#F84565]" />
            Selected
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-4 h-4 rounded bg-amber-500/30 border border-amber-400/60" />
            Held
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-4 h-4 rounded bg-gray-600" />
            Booked
          </span>
        </div>

        <div className="w-full overflow-x-auto pb-2">
          <div className="min-w-max mx-auto flex flex-col items-center mt-2 text-xs text-gray-300">
            <p className="text-[10px] tracking-[0.18em] uppercase text-gray-500 mb-2">
              Front Saver{frontPrice != null ? ` · ${currency}${formatPrice(frontPrice)}` : ""}
            </p>
            <div className="grid grid-cols-2 gap-6 md:gap-4 mb-7">
              {groupRows[0].map((row) => renderSeats(row))}
            </div>

            <p className="text-[10px] tracking-[0.18em] uppercase text-gray-500 mb-2">
              Standard{standardPrice != null ? ` · ${currency}${formatPrice(standardPrice)}` : ""}
            </p>
            <div className="space-y-4 mb-7">
              {groupRows.slice(1, 4).map((pair) => (
                <div key={pair.join("-")} className="flex gap-6 md:gap-4">
                  {pair.map((row) => renderSeats(row))}
                </div>
              ))}
            </div>

            <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70 mb-2">
              VIP Recliner{vipPrice != null ? ` · ${currency}${formatPrice(vipPrice)}` : ""}
            </p>
            <div className="flex gap-6 md:gap-4">
              {groupRows[4].map((row) => renderSeats(row))}
            </div>
          </div>
        </div>

        <button
          onClick={checkout}
          disabled={submitting || !selectedSeats.length}
          className="flex items-center gap-2 mt-14 px-10 py-3 text-sm bg-[#F84565] hover:bg-[#D63854] transition rounded-full font-medium cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting
            ? "Redirecting to Stripe…"
            : totalAmount
            ? `Pay with Stripe (${currency}${formatPrice(totalAmount)})`
            : "Proceed to Checkout"}
          <ArrowRightIcon strokeWidth={3} className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default SeatLayout;
