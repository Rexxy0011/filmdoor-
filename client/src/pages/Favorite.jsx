import React, { useEffect, useState } from "react";
import MovieCard from "../components/MovieCard";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import { useApi } from "../lib/api";
import { useAuth } from "@clerk/clerk-react";

const Favorite = () => {
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();
  const [movies, setMovies] = useState(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setMovies([]);
      return;
    }
    api("/api/favorites")
      .then((d) => setMovies(d.movies || []))
      .catch(() => setMovies([]));
  }, [isLoaded, isSignedIn, api]);

  if (movies === null) return <Loading />;

  return movies.length > 0 ? (
    <div className="pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="150px" left="0px" />
      <BlurCircle bottom="50px" right="50px" />

      <h1 className="text-lg font-medium my-4">Your Favorite Movies</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-10 mt-6">
        {movies.map((movie) => (
          <MovieCard movie={movie} key={movie._id} />
        ))}
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center h-screen">
      <h1 className="text-3xl font-bold text-center">No favorites yet.</h1>
    </div>
  );
};

export default Favorite;
