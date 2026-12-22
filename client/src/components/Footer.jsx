import React from "react";
import { Link } from "react-router-dom";
import { assets } from "../assets/assets";

const Footer = () => {
  return (
    <footer className="px-6 md:px-16 lg:px-36 mt-40 w-full text-gray-300">
      <div className="flex flex-col md:flex-row justify-between w-full gap-10 border-b border-gray-500 pb-14">
        <div className="md:max-w-96">
          <img alt="FilmDoor" className="h-9" src={assets.logo} />
          <p className="mt-6 text-sm text-gray-400">
            Book movie tickets effortlessly. Browse now-showing blockbusters,
            watch official trailers, pick your exact seats, and check out in
            seconds.
          </p>
          <div className="flex items-center gap-2 mt-4">
            <img
              src={assets.googlePlay}
              alt="Google Play"
              className="h-9 w-auto"
            />
            <img
              src={assets.appStore}
              alt="App Store"
              className="h-9 w-auto"
            />
          </div>
        </div>
        <div className="flex-1 flex items-start md:justify-end gap-20 md:gap-40">
          <div>
            <h2 className="font-semibold mb-5">Explore</h2>
            <ul className="text-sm space-y-2 text-gray-400">
              <li>
                <Link to="/" className="hover:text-white transition">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/movies" className="hover:text-white transition">
                  Movies
                </Link>
              </li>
              <li>
                <Link to="/theater" className="hover:text-white transition">
                  Theaters
                </Link>
              </li>
              <li>
                <Link to="/releases" className="hover:text-white transition">
                  Upcoming Releases
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="hover:text-white transition">
                  Admin Portal
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="font-semibold mb-5">Get in touch</h2>
            <div className="text-sm space-y-2 text-gray-400">
              <p>+44 20 7946 0192</p>
              <p>support@filmdoor.app</p>
            </div>
          </div>
        </div>
      </div>
      <p className="pt-4 text-center text-sm pb-5 text-gray-400">
        Copyright {new Date().getFullYear()} © FilmDoor. All Rights Reserved.
      </p>
    </footer>
  );
};

export default Footer;
