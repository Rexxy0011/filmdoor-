import React, { useEffect, useState } from "react";
import MovieCard from "../components/MovieCard";
import BlurCircle from "../components/BlurCircle";
import Loading from "../components/Loading";
import SmartBookBar from "../components/SmartBookBar";
import { publicApi } from "../lib/api";

const Movies = () => {
  const [shows, setShows] = useState(null);

  useEffect(() => {
    publicApi("/api/shows")
      .then((d) => setShows(d.shows))
      .catch(() => setShows([]));
  }, []);

  if (shows === null) return <Loading />;

  return shows.length > 0 ? (
    <div className="pt-28 pb-28 px-6 md:px-16 lg:px-36 xl:px-44 overflow-hidden min-h-[80vh]">
      <BlurCircle top="150px" left="0px" />
      <BlurCircle bottom="50px" right="50px" />

      <SmartBookBar />

      <h1 className="text-lg font-medium my-4">Now Showing</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-10 mt-6">
        {shows.map((movie) => (
          <MovieCard movie={movie} key={movie._id} />
        ))}
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center h-screen">
      <h1 className="text-3xl font-bold text-center">No movies available.</h1>
    </div>
  );
};

export default Movies;
