import React, { useEffect, useState } from "react";
import { Trash2Icon } from "lucide-react";
import toast from "react-hot-toast";
import Title from "./Title";
import Loading from "../../components/Loading";
import {
  isDemoReadOnlyError,
  showDemoReadOnlyToast,
  useApi,
} from "../../lib/api";
import { dateFormat } from "../../lib/dateFormat";
import { formatPrice } from "../../lib/formatPrice";

const ListShows = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const api = useApi();
  const [shows, setShows] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    api("/api/admin/shows")
      .then((d) => setShows(d.shows || []))
      .catch(() => setShows([]));
  }, [api]);

  const handleDelete = async (showId) => {
    setDeletingId(showId);
    try {
      await api(`/api/admin/shows/${showId}`, { method: "DELETE" });
      setShows((prev) => prev.filter((s) => s._id !== showId));
      toast.success("Show deleted");
    } catch (e) {
      if (isDemoReadOnlyError(e)) {
        showDemoReadOnlyToast(e);
      } else {
        toast.error(e.message || "Could not delete show");
      }
    } finally {
      setDeletingId(null);
    }
  };

  if (shows === null) return <Loading />;

  return (
    <>
      <Title text1="List" text2="Shows" />
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#F84565]/20">
            <tr>
              <th className="text-left p-3">Movie</th>
              <th className="text-left p-3">Cinema</th>
              <th className="text-left p-3">Show Time</th>
              <th className="text-left p-3">Occupied Seats</th>
              <th className="text-left p-3">Price</th>
              <th className="text-left p-3">Earnings</th>
              <th className="text-right p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shows.map((s) => {
              const occupied = s.occupiedSeats
                ? Object.keys(s.occupiedSeats).length
                : 0;
              return (
                <tr key={s._id} className="border-b border-gray-700">
                  <td className="p-3">{s.movie?.title}</td>
                  <td className="p-3">
                    <span className="block">{s.theaterName || "-"}</span>
                    {s.screen && (
                      <span className="text-xs text-gray-400">{s.screen}</span>
                    )}
                  </td>
                  <td className="p-3">{dateFormat(s.showDateTime)}</td>
                  <td className="p-3">{occupied}</td>
                  <td className="p-3">
                    {currency}
                    {formatPrice(s.showPrice)}
                  </td>
                  <td className="p-3">
                    {currency}
                    {formatPrice(occupied * s.showPrice)}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      disabled={deletingId === s._id}
                      onClick={() => handleDelete(s._id)}
                      aria-label="Delete show"
                      className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2Icon className="w-4 h-4" />
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
            {shows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-gray-400">
                  No shows yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default ListShows;
