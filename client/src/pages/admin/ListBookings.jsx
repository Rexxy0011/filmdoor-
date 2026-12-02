import React, { useEffect, useState } from "react";
import Title from "./Title";
import Loading from "../../components/Loading";
import { useApi } from "../../lib/api";
import { dateFormat } from "../../lib/dateFormat";
import { formatPrice } from "../../lib/formatPrice";

const ListBookings = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const api = useApi();
  const [bookings, setBookings] = useState(null);

  useEffect(() => {
    api("/api/admin/bookings")
      .then((d) => setBookings(d.bookings || []))
      .catch(() => setBookings([]));
  }, [api]);

  if (bookings === null) return <Loading />;

  return (
    <>
      <Title text1="List" text2="Bookings" />
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#F84565]/20">
            <tr>
              <th className="text-left p-3">User</th>
              <th className="text-left p-3">Movie</th>
              <th className="text-left p-3">Cinema</th>
              <th className="text-left p-3">Show Time</th>
              <th className="text-left p-3">Seats</th>
              <th className="text-left p-3">Amount</th>
              <th className="text-left p-3">Status</th>
              <th className="text-left p-3">Check-In</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b._id} className="border-b border-gray-700">
                <td className="p-3">{b.user?.name}</td>
                <td className="p-3">{b.show?.movie?.title}</td>
                <td className="p-3">
                  <span className="block">{b.show?.theaterName || "-"}</span>
                  {b.show?.screen && (
                    <span className="text-xs text-gray-400">
                      {b.show.screen}
                    </span>
                  )}
                </td>
                <td className="p-3">
                  {b.show?.showDateTime ? dateFormat(b.show.showDateTime) : "-"}
                </td>
                <td className="p-3">{b.bookedSeats.join(", ")}</td>
                <td className="p-3">
                  {currency}
                  {formatPrice(b.amount)}
                </td>
                <td className="p-3">
                  {b.status === "refunded" ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-600/40 text-gray-300">
                      Refunded
                    </span>
                  ) : b.isPaid ? (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                      Paid
                    </span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                      Pending
                    </span>
                  )}
                </td>
                <td className="p-3">
                  {b.checkedInAt ? (
                    <span className="text-xs text-sky-300">Scanned</span>
                  ) : (
                    <span className="text-xs text-gray-500">-</span>
                  )}
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-gray-400">
                  No bookings yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default ListBookings;
