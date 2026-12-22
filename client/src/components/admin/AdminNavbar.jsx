import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import { LogOutIcon } from "lucide-react";
import toast from "react-hot-toast";
import { assets } from "../../assets/assets";
import { useDemoAdmin } from "../../context/DemoAdminContext";

const AdminNavbar = () => {
  const navigate = useNavigate();
  const { isDemoAdmin, logoutDemoAdmin } = useDemoAdmin();

  const handleExitDemo = async () => {
    await logoutDemoAdmin();
    toast.success("Exited Demo Admin mode");
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="flex items-center justify-between px-6 md:px-10 h-16 border-b border-gray-300/30 flex-shrink-0">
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
        {isDemoAdmin ? (
          <button
            type="button"
            onClick={handleExitDemo}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 transition cursor-pointer"
          >
            <LogOutIcon className="w-3.5 h-3.5" />
            Exit Demo
          </button>
        ) : (
          <UserButton afterSignOutUrl="/" />
        )}
      </div>
    </div>
  );
};

export default AdminNavbar;
