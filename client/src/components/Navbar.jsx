import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { assets } from "../assets/assets";
import { MenuIcon, SearchIcon, XIcon, ShieldIcon } from "lucide-react";
import { useAuth, useClerk, UserButton, useUser } from "@clerk/clerk-react";
import { publicApi, useApi } from "../lib/api";
import { useDemoAdmin } from "../context/DemoAdminContext";
import SmartBookBar from "./SmartBookBar";

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTab, setSearchTab] = useState("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const { user } = useUser();
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const { isDemoAdmin } = useDemoAdmin();
  const api = useApi();
  const navigate = useNavigate();

  const navLinkStyle = ({ isActive }) =>
    `text-sm transition duration-200 ${
      isActive ? "text-white font-medium" : "text-gray-400 hover:text-white"
    }`;

  useEffect(() => {
    if (isDemoAdmin) {
      setIsAdmin(true);
      return;
    }
    if (!isSignedIn) {
      setIsAdmin(false);
      return;
    }
    api("/api/admin/is-admin")
      .then((d) => setIsAdmin(!!d.isAdmin))
      .catch(() => setIsAdmin(false));
  }, [isSignedIn, isDemoAdmin, api]);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      publicApi(`/api/shows/search?q=${encodeURIComponent(query.trim())}`)
        .then((d) => {
          if (active) setResults(d.shows || []);
        })
        .catch(() => {
          if (active) setResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, searchOpen]);

  const openSearch = () => {
    setQuery("");
    setSearchOpen(true);
  };

  const selectMovie = (id) => {
    setSearchOpen(false);
    setQuery("");
    navigate(`/movies/${id}`);
    scrollTo(0, 0);
  };

  return (
    <>
      <header className="absolute top-0 left-0 z-40 w-full flex items-center justify-between px-6 md:px-16 lg:px-36 h-[72px] text-white">
        <Link to="/" className="max-md:flex-1">
          <img src={assets.logo} alt="FilmDoor" className="w-36 h-auto" />
        </Link>

        {/* Mobile overlay */}
        {isOpen && (
          <div className="fixed inset-0 z-50 bg-[#09090B]/95 backdrop-blur-md flex flex-col items-center justify-center gap-8 text-lg font-medium">
            <XIcon
              className="absolute top-6 right-6 w-6 h-6 cursor-pointer"
              onClick={() => setIsOpen(false)}
            />
            <Link
              to="/"
              onClick={() => setIsOpen(false)}
              className="hover:text-[#F84565] transition"
            >
              Home
            </Link>
            <Link
              to="/movies"
              onClick={() => setIsOpen(false)}
              className="hover:text-[#F84565] transition"
            >
              Movies
            </Link>
            <Link
              to="/theater"
              onClick={() => setIsOpen(false)}
              className="hover:text-[#F84565] transition"
            >
              Theaters
            </Link>
            <Link
              to="/releases"
              onClick={() => setIsOpen(false)}
              className="hover:text-[#F84565] transition"
            >
              Releases
            </Link>
            <Link
              to="/favorite"
              onClick={() => setIsOpen(false)}
              className="hover:text-[#F84565] transition"
            >
              Favorites
            </Link>
            {user && (
              <Link
                to="/my-bookings"
                onClick={() => setIsOpen(false)}
                className="hover:text-[#F84565] transition"
              >
                My Bookings
              </Link>
            )}
            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setIsOpen(false)}
                className="text-[#F84565] hover:underline underline-offset-4"
              >
                Admin Panel
              </Link>
            )}
          </div>
        )}

        {/* Desktop menu */}
        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/" end className={navLinkStyle}>
            Home
          </NavLink>
          <NavLink to="/movies" className={navLinkStyle}>
            Movies
          </NavLink>
          <NavLink to="/theater" className={navLinkStyle}>
            Theaters
          </NavLink>
          <NavLink to="/releases" className={navLinkStyle}>
            Releases
          </NavLink>
          <NavLink to="/favorite" className={navLinkStyle}>
            Favorites
          </NavLink>
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-4 md:gap-6">
          <button
            type="button"
            aria-label="Search movies"
            onClick={openSearch}
            className="p-1.5 rounded-full hover:bg-white/10 transition cursor-pointer"
          >
            <SearchIcon className="w-5 h-5 md:w-6 md:h-6" />
          </button>

          {!user ? (
            <>
              {isDemoAdmin && (
                <button
                  onClick={() => navigate("/admin")}
                  className="hidden sm:flex items-center gap-1.5 text-sm border border-amber-400/70 text-amber-300 px-3.5 py-1 rounded-full hover:bg-amber-400/15 transition cursor-pointer"
                >
                  <ShieldIcon className="w-3.5 h-3.5" />
                  Demo Admin
                </button>
              )}
              <button
                onClick={openSignIn}
                className="px-4 py-1 sm:px-7 sm:py-2 border border-[#F84565] bg-[#F84565] hover:bg-[#D63854] text-white rounded-full font-medium cursor-pointer transition"
              >
                Login
              </button>
            </>
          ) : (
            <>
              {isAdmin && (
                <button
                  onClick={() => navigate("/admin")}
                  className="hidden sm:flex items-center gap-1.5 text-sm border border-[#F84565] text-[#F84565] px-3.5 py-1 rounded-full hover:bg-[#F84565] hover:text-white transition cursor-pointer"
                >
                  <ShieldIcon className="w-3.5 h-3.5" />
                  Admin
                </button>
              )}
              <button
                onClick={() => navigate("/my-bookings")}
                className="hidden sm:inline-block text-sm border border-white px-4 py-1 rounded-full hover:bg-white hover:text-black transition cursor-pointer"
              >
                My Bookings
              </button>
              <UserButton afterSignOutUrl="/" />
            </>
          )}
        </div>

        {/* Mobile menu icon */}
        <MenuIcon
          className="max-md:ml-4 md:hidden w-8 h-8 cursor-pointer"
          onClick={() => setIsOpen(true)}
        />
      </header>

      {/* Search & Smart Book Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#141418] border border-gray-700 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-gray-800">
              <div className="flex items-center gap-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSearchTab("search")}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                    searchTab === "search"
                      ? "bg-white/10 text-white"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  Search Movies
                </button>
                <button
                  type="button"
                  onClick={() => setSearchTab("smart")}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                    searchTab === "smart"
                      ? "bg-[#F84565] text-white"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  Quick Find
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            {searchTab === "search" ? (
              <>
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-800">
                  <SearchIcon className="w-5 h-5 text-gray-400" />
                  <input
                    autoFocus
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search now-showing movies, genres, or cast…"
                    className="flex-1 bg-transparent text-white outline-none text-sm"
                  />
                </div>
                <div className="max-h-96 overflow-y-auto p-3 space-y-2">
                  {searching ? (
                    <p className="text-sm text-gray-400 text-center py-6">
                      Searching…
                    </p>
                  ) : results.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-6">
                      No matching movies found.
                    </p>
                  ) : (
                    results.map((m) => (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => selectMovie(m._id)}
                        className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white/10 transition text-left cursor-pointer"
                      >
                        <img
                          src={m.poster_path || m.backdrop_path}
                          alt={m.title}
                          className="w-12 h-16 object-cover rounded"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate">{m.title}</p>
                          <p className="text-xs text-gray-400 truncate">
                            {(m.release_date || "").split("-")[0]}
                            {m.genres?.length
                              ? ` • ${m.genres.map((g) => g.name).join(", ")}`
                              : ""}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="p-4 max-h-[75vh] overflow-y-auto">
                <SmartBookBar
                  compact
                  onNavigate={() => setSearchOpen(false)}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
