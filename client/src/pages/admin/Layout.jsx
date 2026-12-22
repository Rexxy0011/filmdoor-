import React from "react";
import { EyeIcon } from "lucide-react";
import AdminNavbar from "../../components/admin/AdminNavbar";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { Outlet } from "react-router-dom";
import { useDemoAdmin } from "../../context/DemoAdminContext";

const Layout = () => {
  const { isDemoAdmin } = useDemoAdmin();

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <AdminNavbar />
      {isDemoAdmin && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 text-amber-200 text-xs text-center flex-shrink-0"
        >
          <EyeIcon className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
          <span>
            Demo Admin Mode (Read-Only) — Explore all dashboards and data
            freely. Edits, uploads, and deletions are disabled.
          </span>
        </div>
      )}
      <div className="flex flex-1 min-h-0">
        <AdminSidebar />
        <div className="flex-1 px-4 py-10 md:px-10 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default Layout;
