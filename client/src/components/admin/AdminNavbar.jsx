import React from "react";
import { Link } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import { assets } from "../../assets/assets";

const AdminNavbar = () => {
  return (
    <div className="flex items-center justify-between px-6 md:px-10 h-16 border-b border-gray-300/30">
      <Link to="/">
        <img src={assets.logo} alt="FilmDoor logo" className="w-36 h-auto" />
      </Link>
      <div className="flex items-center gap-4">
        <Link
          to="/"
          className="text-sm text-gray-300 hover:text-white transition"
        >
          Back to Site
        </Link>
        <UserButton afterSignOutUrl="/" />
      </div>
    </div>
  );
};

export default AdminNavbar;
