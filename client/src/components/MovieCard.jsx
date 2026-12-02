import { StarIcon } from "lucide-react";
import React from "react";
import { useNavigate } from "react-router-dom";
import timeFormat from "../lib/timeFormat";

const MovieCard = ({ movie, theaterId = "" }) => {
  const navigate = useNavigate();
  const targetUrl = `/movies/${movie._id}${
    theaterId ? `?theater=${encodeURIComponent(theaterId)}` : ""
  }`;

  return (
    <div className="min-w-0 flex flex-col justify-between p-3 bg-gray-800 rounded-2xl hover:-translate-y-1 transition duration-300">
      <img
        onClick={() => {
          navigate(targetUrl);
          scrollTo(0, 0);
        }}
        src={movie.backdrop_path || movie.poster_path}
        alt={movie.title}
        className="rounded-lg aspect-video w-full object-cover object-center cursor-pointer bg-gray-900"
      />

      <p className="font-semibold mt-2 truncate">{movie.title}</p>

      <p className="text-sm text-gray-400 mt-2">
        {movie.release_date ? new Date(movie.release_date).getFullYear() : "TBA"} •{" "}
        {(movie.genres || [])
          .slice(0, 2)
          .map((genre) => genre.name)
          .join(" | ") || "Movie"}{" "}
        {movie.runtime ? `• ${timeFormat(movie.runtime)}` : ""}
      </p>

      <div className="flex items-center justify-between mt-4">
        <button
          onClick={() => {
            navigate(targetUrl);
            scrollTo(0, 0);
          }}
          className="px-4 py-2 text-xs bg-[#F84565] hover:bg-[#D63854] transition rounded-full font-medium cursor-pointer text-white"
        >
          Buy Tickets
        </button>

        <p className="flex items-center gap-1 text-sm text-gray-400">
          <StarIcon className="w-4 h-4 text-[#F84565] fill-[#F84565]" />
          {movie.vote_average?.toFixed(1)}
        </p>
      </div>
    </div>
  );
};

export default MovieCard;
