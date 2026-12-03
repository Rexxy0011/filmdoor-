import React, { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import ReactPlayer from "react-player";
import BlurCircle from "../components/BlurCircle";
import { StarIcon, Heart, PlayCircleIcon, XIcon } from "lucide-react";
import timeFormat from "../lib/timeFormat";
import DateSelect from "../components/DateSelect";
import MovieCard from "../components/MovieCard";
import Loading from "../components/Loading";
import { getCachedPublicApi, publicApi, useApi } from "../lib/api";
import { useAuth, useClerk } from "@clerk/clerk-react";
import toast from "react-hot-toast";

const MovieDetails = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const initialTheater = searchParams.get("theater") || "";
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const api = useApi();

  const cachedShow = getCachedPublicApi(`/api/shows/${id}`);
  const [show, setShow] = useState(cachedShow);
  const [loading, setLoading] = useState(!cachedShow);
  const [error, setError] = useState(null);
  const [alsoLike, setAlsoLike] = useState(
    () => getCachedPublicApi("/api/shows")?.shows || []
  );
  const [isFav, setIsFav] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);

  useEffect(() => {
    const hit = getCachedPublicApi(`/api/shows/${id}`);
    if (hit) {
      setShow(hit);
      setLoading(false);
      setError(null);
    } else {
      setLoading(true);
      setError(null);
      publicApi(`/api/shows/${id}`)
        .then((d) => setShow(d))
        .catch((e) => {
          setShow(null);
          setError(e.message || "Movie not found");
        })
        .finally(() => setLoading(false));
    }

    publicApi("/api/shows")
      .then((d) => setAlsoLike(d.shows || []))
      .catch(() => setAlsoLike([]));
  }, [id]);

  useEffect(() => {
    if (!isSignedIn) {
      setIsFav(false);
      return;
    }
    api("/api/favorites")
      .then((d) => setIsFav((d.movies || []).some((m) => m._id === id)))
      .catch(() => {});
  }, [id, isSignedIn, api]);

  const toggleFav = async () => {
    if (!isSignedIn) return openSignIn();
    try {
      const d = await api(`/api/favorites/${id}/toggle`, { method: "POST" });
      setIsFav(d.favorited);
      toast.success(
        d.favorited ? "Added to favorites" : "Removed from favorites"
      );
    } catch (e) {
      toast.error(e.message);
    }
  };

  const handleWatchTrailer = () => {
    if (!show?.movie?.trailerUrl) {
      return toast("No trailer available for this movie");
    }
    setTrailerOpen(true);
  };

  if (loading) return <Loading />;

  if (error || !show) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 px-6 text-center">
        <h1 className="text-3xl font-bold">{error || "Movie not found"}</h1>
        <button
          onClick={() => navigate("/movies")}
          className="px-6 py-2.5 text-sm bg-[#F84565] hover:bg-[#D63854] text-white rounded-full cursor-pointer transition"
        >
          Back to Movies
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="px-6 md:px-16 lg:px-40 pt-28 md:pt-32">
        <div className="flex flex-col md:flex-row gap-8 max-w-6xl mx-auto">
          <img
            src={show.movie.poster_path}
            alt={show.movie.title}
            className="max-md:mx-auto rounded-xl h-104 max-w-70 object-cover"
          />
          <div className="relative flex flex-col gap-3">
            <BlurCircle top="-100px" left="100px" />
            <p className="text-[#F84565] font-medium">
              {(show.movie.original_language || "").toUpperCase()}
            </p>
            <h1 className="text-4xl font-semibold max-w-96">
              {show.movie.title}
            </h1>
            <div className="flex items-center gap-2 text-gray-300">
              <StarIcon className="w-5 h-5 text-[#F84565] fill-[#F84565]" />
              {Number(show.movie.vote_average || 0).toFixed(1)} User Rating
            </div>
            <p className="text-gray-400 mt-2 text-sm leading-tight max-w-xl">
              {show.movie.overview}
            </p>
            <p>
              {show.movie.runtime ? `${timeFormat(show.movie.runtime)} • ` : ""}
              {(show.movie.genres || []).map((g) => g.name).join(", ")}
              {show.movie.release_date
                ? ` • ${show.movie.release_date.split("-")[0]}`
                : ""}
            </p>
            <div className="flex items-center flex-wrap gap-4 mt-4">
              <button
                onClick={handleWatchTrailer}
                className="flex items-center gap-2 px-7 py-3 text-sm bg-gray-800 hover:bg-gray-900 transition rounded-md font-medium cursor-pointer active:scale-95"
              >
                <PlayCircleIcon className="w-5 h-5" />
                Watch Trailer
              </button>
              <a
                href="#dateSelect"
                className="px-10 py-3 text-sm bg-[#F84565] hover:bg-[#D63854] transition rounded-md font-medium cursor-pointer active:scale-95 text-white"
              >
                Buy Tickets
              </a>
              <button
                onClick={toggleFav}
                aria-label="Toggle favorite"
                className="bg-gray-700 p-2.5 rounded-full transition cursor-pointer active:scale-95"
              >
                <Heart
                  className={`w-5 h-5 text-white ${
                    isFav ? "fill-[#F84565] text-[#F84565]" : ""
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {(show.movie.casts || []).length > 0 && (
          <>
            <p className="text-lg font-medium mt-20">Your Favorite Cast</p>
            <div className="flex flex-wrap gap-4 mt-6">
              {show.movie.casts.slice(0, 11).map((cast, idx) => (
                <div
                  key={idx}
                  className="flex flex-col items-center text-center w-24"
                >
                  <img
                    src={cast.profile_path}
                    alt={cast.name}
                    className="rounded-full h-20 w-20 aspect-square object-cover bg-gray-800"
                  />
                  <p className="font-medium text-xs mt-3">{cast.name}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <DateSelect
        dateTime={show.dateTime}
        theaters={show.theaters}
        initialTheater={initialTheater}
        id={id}
      />

      {alsoLike.filter((m) => m._id !== id).length > 0 && (
        <>
          <p className="text-lg font-medium mt-20 mb-8 px-6 md:px-16 lg:px-36">
            You May Also Like
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 px-6 md:px-16 lg:px-36">
            {alsoLike
              .filter((m) => m._id !== id)
              .slice(0, 4)
              .map((m) => (
                <MovieCard key={m._id} movie={m} />
              ))}
          </div>
        </>
      )}

      <div className="flex justify-center mt-20">
        <button
          onClick={() => {
            navigate("/movies");
            scrollTo(0, 0);
          }}
          className="px-10 py-3 text-sm bg-[#F84565] hover:bg-[#D63854] text-white transition rounded-md font-medium cursor-pointer"
        >
          Show More
        </button>
      </div>

      {trailerOpen && show.movie.trailerUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl bg-black rounded-xl overflow-hidden border border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setTrailerOpen(false)}
              aria-label="Close trailer"
              className="absolute top-3 right-3 z-10 bg-black/70 hover:bg-black text-white p-1.5 rounded-full cursor-pointer"
            >
              <XIcon className="w-5 h-5" />
            </button>
            <div className="w-full aspect-video">
              <ReactPlayer
                src={show.movie.trailerUrl}
                width="100%"
                height="100%"
                controls
                playing
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default MovieDetails;
