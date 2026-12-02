import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import ReactPlayer from "react-player";
import BlurCircle from "./BlurCircle";
import { dummyTrailers } from "../assets/assets";
import { PlayCircleIcon, TicketIcon } from "lucide-react";
import { publicApi } from "../lib/api";

const TrailersSection = () => {
  const navigate = useNavigate();
  const [trailers, setTrailers] = useState(dummyTrailers);
  const [currentTrailer, setCurrentTrailer] = useState(dummyTrailers[0]);
  const [playing, setPlaying] = useState(false);

  const playerWrapRef = useRef(null);
  const playingRef = useRef(false);
  const isVisibleRef = useRef(false);
  const autoPausedRef = useRef(false);

  useEffect(() => {
    publicApi("/api/shows/trailers")
      .then((d) => {
        if (d.trailers?.length) {
          setTrailers(d.trailers);
          setCurrentTrailer(d.trailers[0]);
        }
      })
      .catch(() => {});
  }, []);

  // Auto-pause when scrolling past the trailer, and resume when scrolling back
  useEffect(() => {
    const el = playerWrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        isVisibleRef.current = visible;
        if (!visible) {
          if (playingRef.current) {
            autoPausedRef.current = true;
            setPlaying(false);
          }
        } else if (autoPausedRef.current && document.visibilityState === "visible") {
          autoPausedRef.current = false;
          setPlaying(true);
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (playingRef.current) {
          autoPausedRef.current = true;
          setPlaying(false);
        }
      } else if (autoPausedRef.current && isVisibleRef.current) {
        autoPausedRef.current = false;
        setPlaying(true);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const handleSelectTrailer = (trailer) => {
    autoPausedRef.current = false;
    setCurrentTrailer(trailer);
    playingRef.current = true;
    setPlaying(true);
  };

  return (
    <div className="px-6 md:px-16 lg:px-24 xl:px-44 py-20 overflow-hidden">
      <div className="flex items-center justify-between max-w-[960px] mx-auto">
        <div>
          <p className="text-gray-300 font-medium text-lg">Recent Trailers</p>
          {currentTrailer?.title && (
            <p className="text-sm text-gray-400 mt-0.5">
              Now playing:{" "}
              <span className="text-white font-medium">
                {currentTrailer.title}
              </span>
            </p>
          )}
        </div>
        {currentTrailer?.isNowShowing && currentTrailer?.movieId && (
          <button
            type="button"
            onClick={() => {
              navigate(`/movies/${currentTrailer.movieId}`);
              scrollTo(0, 0);
            }}
            className="flex items-center gap-1.5 text-xs bg-[#F84565] hover:bg-[#D63854] text-white px-4 py-2 rounded-full font-medium cursor-pointer transition"
          >
            <TicketIcon className="w-3.5 h-3.5" />
            Book Tickets
          </button>
        )}
      </div>

      <div ref={playerWrapRef} className="relative mt-6 max-w-[960px] mx-auto">
        <BlurCircle top="-100px" right="-100px" />

        {currentTrailer && (
          <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
            <ReactPlayer
              key={currentTrailer.videoUrl}
              src={currentTrailer.videoUrl}
              playing={playing}
              onPlay={() => {
                playingRef.current = true;
                autoPausedRef.current = false;
                setPlaying(true);
              }}
              onPause={() => {
                playingRef.current = false;
                setPlaying(false);
                if (isVisibleRef.current && document.visibilityState === "visible") {
                  autoPausedRef.current = false;
                }
              }}
              onEnded={() => {
                playingRef.current = false;
                autoPausedRef.current = false;
                setPlaying(false);
              }}
              width="100%"
              height="100%"
              controls
            />
          </div>
        )}
      </div>

      <div className="group grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 md:gap-5 mt-8 max-w-[960px] mx-auto">
        {trailers.map((trailer) => {
          const active = currentTrailer?.videoUrl === trailer.videoUrl;
          return (
            <div
              key={trailer.videoUrl}
              onClick={() => handleSelectTrailer(trailer)}
              className={`relative hover:-translate-y-1 duration-300 transition cursor-pointer rounded-lg overflow-hidden border-2 ${
                active ? "border-[#F84565]" : "border-transparent"
              }`}
            >
              <img
                src={trailer.image}
                alt={trailer.title || "trailer"}
                className="w-full aspect-video object-cover brightness-75"
              />
              <PlayCircleIcon
                strokeWidth={1.6}
                className="absolute top-1/2 left-1/2 w-8 h-8 transform -translate-x-1/2 -translate-y-1/2 text-white drop-shadow"
              />
              {trailer.title && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2.5 py-1.5">
                  <p className="text-[11px] font-medium text-white truncate">
                    {trailer.title}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TrailersSection;
