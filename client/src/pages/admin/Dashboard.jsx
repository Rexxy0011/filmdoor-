import React, { useCallback, useEffect, useState } from "react";
import {
  ChartLineIcon,
  CircleDollarSignIcon,
  PlayCircleIcon,
  UsersIcon,
  StarIcon,
} from "lucide-react";
import Title from "./Title";
import Loading from "../../components/Loading";
import { useApi } from "../../lib/api";
import { dateFormat } from "../../lib/dateFormat";
import { formatPrice } from "../../lib/formatPrice";

const Dashboard = () => {
  const currency = import.meta.env.VITE_CURRENCY || "$";
  const api = useApi();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(() => {
    setError(null);
    setData(null);
    api("/api/admin/dashboard")
      .then(setData)
      .catch((e) => setError(e.message || "Failed to load dashboard"));
  }, [api]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <p className="text-red-400">{error}</p>
        <button
          onClick={loadDashboard}
          className="px-5 py-2 text-sm bg-[#F84565] hover:bg-[#D63854] rounded-md cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return <Loading />;

  const cards = [
    { title: "Total Bookings", value: data.totalBookings, icon: ChartLineIcon },
    {
      title: "Total Revenue",
      value: `${currency}${formatPrice(data.totalRevenue)}`,
      icon: CircleDollarSignIcon,
    },
    {
      title: "Active Shows",
      value: data.activeShows?.length || 0,
      icon: PlayCircleIcon,
    },
    { title: "Total Users", value: data.totalUser, icon: UsersIcon },
  ];

  return (
    <>
      <Title text1="Admin" text2="Dashboard" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {cards.map((c) => (
          <div
            key={c.title}
            className="bg-[#F84565]/10 border border-[#F84565]/20 rounded-md p-4 flex items-center justify-between"
          >
            <div>
              <p className="text-sm text-gray-300">{c.title}</p>
              <p className="text-xl font-semibold">{c.value}</p>
            </div>
            <c.icon className="w-8 h-8 text-[#F84565]" />
          </div>
        ))}
      </div>

      <p className="mt-10 text-lg font-medium">Active Shows</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mt-4">
        {(data.activeShows || []).map((s) => (
          <div
            key={s._id}
            className="bg-[#1f1f26] border border-gray-700 rounded-md overflow-hidden"
          >
            <img
              src={s.movie?.poster_path}
              alt={s.movie?.title}
              className="w-full aspect-[2/3] object-cover"
            />
            <div className="p-3">
              <p className="font-medium truncate">{s.movie?.title}</p>
              <div className="flex items-center gap-1 text-xs text-gray-300 mt-1">
                <StarIcon className="w-3 h-3 text-[#F84565] fill-[#F84565]" />
                {Number(s.movie?.vote_average || 0).toFixed(1)}
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {dateFormat(s.showDateTime)}
              </p>
              <p className="text-sm mt-1">
                {currency}
                {formatPrice(s.showPrice)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};

export default Dashboard;
