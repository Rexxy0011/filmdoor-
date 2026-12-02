import React, { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  QrCodeIcon,
  CalendarPlusIcon,
  RotateCcwIcon,
  ClockIcon,
  XIcon,
  CheckCircle2Icon,
} from "lucide-react";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import timeFormat from "../lib/timeFormat";
import { dateFormat } from "../lib/dateFormat";
import { formatPrice } from "../lib/formatPrice";
import { useApi } from "../lib/api";
import { useAuth } from "@clerk/clerk-react";
import toast from "react-hot-toast";

function formatCountdown(expiresAt, nowMs) {
  if (!expiresAt) return null;
  const diff = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  if (diff <= 0) return "Expired";
  const m = Math.floor(diff / 60);
  const s = String(diff % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const MyBookings = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();
  const [bookings, setBookings] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [activePass, setActivePass] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadBookings = useCallback(() => {
    api("/api/bookings/my")
      .then((d) => setBookings(d.bookings || []))
      .catch(() => setBookings([]));
  }, [api]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setBookings([]);
      return;
    }
    loadBookings();
  }, [isLoaded, isSignedIn, loadBookings]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handlePayNow = async (booking) => {
    setBusyId(booking._id);
    try {
      const res = await api(`/api/bookings/${booking._id}/pay`, {
        method: "POST",
      });
      if (res.paid) {
        toast.success("Booking is already paid!");
        loadBookings();
        return;
      }
      if (res.url) window.location.href = res.url;
    } catch (e) {
      toast.error(e.message || "Could not start payment");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (bookingId) => {
    setBusyId(bookingId);
    try {
      await api(`/api/bookings/${bookingId}`, { method: "DELETE" });
      toast.success("Unpaid booking cancelled and seats released");
      setBookings((prev) => prev.filter((b) => b._id !== bookingId));
    } catch (e) {
      toast.error(e.message || "Could not cancel booking");
    } finally {
      setBusyId(null);
    }
  };

  const handleRefund = async (booking) => {
    if (
      !window.confirm(
        `Cancel and refund your tickets (${booking.bookedSeats.join(
          ", "
        )}) via Stripe?`
      )
    ) {
      return;
    }
    setBusyId(booking._id);
    try {
      await api(`/api/bookings/${booking._id}/refund`, { method: "POST" });
      toast.success("Stripe refund initiated and seats released!");
      loadBookings();
    } catch (e) {
      toast.error(e.message || "Refund failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadCalendar = async (booking) => {
    setBusyId(booking._id);
    try {
      const blob = await api(`/api/bookings/${booking._id}/calendar.ics`, {
        raw: true,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `filmdoor-${booking._id}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Calendar invite downloaded");
    } catch (e) {
      toast.error(e.message || "Could not download calendar file");
    } finally {
      setBusyId(null);
    }
  };

  if (bookings === null) return <Loading />;

  return (
    <div className="relative px-6 md:px-16 lg:px-40 pt-28 md:pt-32 min-h-[80vh]">
      <BlurCircle top="100px" left="100px" />
      <BlurCircle bottom="0px" left="600px" />

      <h1 className="text-lg font-semibold mb-4">My Bookings</h1>

      {bookings.length === 0 ? (
        <p className="text-gray-400">You have no bookings yet.</p>
      ) : (
        bookings.map((booking) => {
          const isBusy = busyId === booking._id;
          const isRefunded = booking.status === "refunded";
          const isPaidActive = booking.isPaid && !isRefunded;
          const showMs = booking.show?.showDateTime
            ? new Date(booking.show.showDateTime).getTime()
            : 0;
          const canRefund =
            isPaidActive &&
            !booking.checkedInAt &&
            showMs - nowMs > 2 * 60 * 60 * 1000;
          const holdCountdown = !booking.isPaid
            ? formatCountdown(booking.holdExpiresAt, nowMs)
            : null;

          return (
            <div
              key={booking._id}
              className="flex flex-col md:flex-row justify-between gap-4 bg-[#F84565]/[0.08] border border-[#F84565]/20 rounded-lg p-4 mt-4 max-w-4xl"
            >
              <img
                src={booking.show?.movie?.poster_path}
                alt={booking.show?.movie?.title}
                className="md:max-w-45 aspect-video object-cover object-center rounded bg-gray-800"
              />

              <div className="flex flex-col flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-lg font-semibold">
                    {booking.show?.movie?.title || "Show unavailable"}
                  </p>
                  {isRefunded ? (
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-gray-500/30 text-gray-300">
                      Refunded
                    </span>
                  ) : booking.checkedInAt ? (
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-sky-500/20 text-sky-300">
                      Checked In
                    </span>
                  ) : booking.isPaid ? (
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-emerald-500/20 text-emerald-300">
                      Paid
                    </span>
                  ) : (
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-amber-500/20 text-amber-300 flex items-center gap-1">
                      <ClockIcon className="w-3 h-3" />
                      Pending{holdCountdown ? ` • ${holdCountdown}` : ""}
                    </span>
                  )}
                </div>

                {booking.show?.movie?.runtime && (
                  <p className="text-gray-400 text-sm">
                    {timeFormat(booking.show.movie.runtime)}
                  </p>
                )}
                {booking.show?.theaterName && (
                  <p className="text-gray-300 text-xs mt-1">
                    {booking.show.theaterName}
                    {booking.show.screen ? ` · ${booking.show.screen}` : ""}
                  </p>
                )}
                {booking.show?.showDateTime && (
                  <p className="text-gray-400 text-sm mt-auto">
                    {dateFormat(booking.show.showDateTime)}
                  </p>
                )}
              </div>

              <div className="flex flex-col md:items-end md:text-right justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <p className="text-2xl font-semibold">
                    {currency}
                    {formatPrice(booking.amount)}
                  </p>

                  {!booking.isPaid && (
                    <>
                      <button
                        disabled={isBusy}
                        onClick={() => handlePayNow(booking)}
                        className="bg-[#F84565] hover:bg-[#D63854] px-4 py-1.5 rounded-full text-sm font-medium text-white cursor-pointer transition active:scale-95 disabled:opacity-50"
                      >
                        {isBusy ? "Loading…" : "Pay Now"}
                      </button>
                      <button
                        disabled={isBusy}
                        onClick={() => handleCancel(booking._id)}
                        className="border border-gray-500 hover:border-white px-3.5 py-1.5 rounded-full text-xs text-gray-300 hover:text-white cursor-pointer transition disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>

                <div className="text-sm space-y-1">
                  <p>
                    <span className="text-gray-400">Total Tickets: </span>
                    {booking.bookedSeats.length}
                  </p>
                  <p>
                    <span className="text-gray-400">Seat Numbers: </span>
                    {booking.bookedSeats.join(", ")}
                  </p>
                </div>

                {isPaidActive && (
                  <div className="flex flex-wrap items-center gap-2 justify-end">
                    {booking.ticketCode && (
                      <button
                        type="button"
                        onClick={() => setActivePass(booking)}
                        className="flex items-center gap-1.5 text-xs bg-[#F84565] hover:bg-[#D63854] text-white px-3 py-1.5 rounded-full cursor-pointer transition"
                      >
                        <QrCodeIcon className="w-3.5 h-3.5" />
                        View QR Pass
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDownloadCalendar(booking)}
                      className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-full cursor-pointer transition disabled:opacity-50"
                    >
                      <CalendarPlusIcon className="w-3.5 h-3.5" />
                      Add to Calendar
                    </button>
                    {canRefund && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRefund(booking)}
                        className="flex items-center gap-1 text-xs border border-gray-500 hover:border-red-400 hover:text-red-300 text-gray-300 px-3 py-1.5 rounded-full cursor-pointer transition disabled:opacity-50"
                      >
                        <RotateCcwIcon className="w-3.5 h-3.5" />
                        Refund
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}

      {/* Digital QR Ticket Pass Modal */}
      {activePass && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActivePass(null)}
        >
          <div
            className="relative w-full max-w-sm bg-[#141418] border border-[#F84565]/40 rounded-2xl p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePass(null)}
              aria-label="Close pass"
              className="absolute top-3 right-3 text-gray-400 hover:text-white cursor-pointer"
            >
              <XIcon className="w-5 h-5" />
            </button>

            <p className="text-xs uppercase tracking-widest text-[#F84565] font-semibold">
              FilmDoor Digital Pass
            </p>
            <h2 className="text-xl font-bold mt-1">
              {activePass.show?.movie?.title}
            </h2>
            {activePass.show?.showDateTime && (
              <p className="text-xs text-gray-400 mt-1">
                {dateFormat(activePass.show.showDateTime)}
              </p>
            )}

            <div className="bg-white p-4 rounded-xl inline-block my-5">
              <QRCodeSVG
                value={activePass.ticketCode}
                size={200}
                level="M"
              />
            </div>

            <div className="bg-white/5 rounded-lg p-3 text-left text-xs space-y-1.5">
              {activePass.show?.theaterName && (
                <div className="flex justify-between gap-3">
                  <span className="text-gray-400">Cinema</span>
                  <span className="font-medium text-white text-right">
                    {activePass.show.theaterName}
                    {activePass.show.screen
                      ? ` (${activePass.show.screen})`
                      : ""}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-gray-400">Seats</span>
                <span className="font-semibold text-white">
                  {activePass.bookedSeats.join(", ")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Ticket Code</span>
                <span className="font-mono text-gray-200">
                  {activePass.ticketCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Status</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2Icon className="w-3.5 h-3.5" />
                  {activePass.checkedInAt ? "Checked In" : "Valid for Entry"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadCalendar(activePass)}
              className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 text-xs font-medium bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer transition"
            >
              <CalendarPlusIcon className="w-4 h-4" />
              Download Calendar Invite (.ics)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyBookings;
