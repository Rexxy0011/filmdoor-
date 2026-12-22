import React from "react";
import { NavLink } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import {
  LayoutDashboardIcon,
  PlusSquareIcon,
  ListIcon,
  ListCollapseIcon,
  QrCodeIcon,
} from "lucide-react";
import { assets } from "../../assets/assets";
import { useDemoAdmin } from "../../context/DemoAdminContext";

const AdminSidebar = () => {
  const { user } = useUser();
  const { isDemoAdmin, demoUser } = useDemoAdmin();

  const displayName = isDemoAdmin
    ? demoUser?.name || "Demo Admin"
    : [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
      user?.username ||
      "Admin";
  const avatarUrl = isDemoAdmin ? assets.profile : user?.imageUrl || assets.profile;

  const adminNavLinks = [
    { name: "Dashboard", path: "/admin", icon: LayoutDashboardIcon, end: true },
    { name: "Add Shows", path: "/admin/add-shows", icon: PlusSquareIcon },
    { name: "List Shows", path: "/admin/list-shows", icon: ListIcon },
    {
      name: "List Bookings",
      path: "/admin/list-bookings",
      icon: ListCollapseIcon,
    },
    {
      name: "Door Check-In",
      path: "/admin/check-in",
      icon: QrCodeIcon,
    },
  ];

  return (
    <div
      className="h-full md:flex flex-col items-center pt-8
                    max-w-13 md:max-w-60 w-full border-r border-gray-300/20 text-sm overflow-y-auto"
    >
      <img
        src={avatarUrl}
        alt="sidebar avatar"
        className="h-9 md:h-14 w-9 md:w-14 rounded-full mx-auto object-cover"
      />
      <p className="mt-2 text-base max-md:hidden truncate max-w-[90%]">
        {displayName}
      </p>
      {isDemoAdmin && (
        <span className="mt-1 text-[11px] text-amber-300/90 max-md:hidden">
          Read-Only Preview
        </span>
      )}

      <div className="w-full">
        {adminNavLinks.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            end={link.end}
            className={({ isActive }) =>
              `relative flex items-center max-md:justify-center gap-2 w-full
               py-2.5 md:pl-10 first:mt-6 text-gray-400
               ${isActive ? "bg-[#F84565]/15 text-[#F84565] group" : ""}`
            }
          >
            {({ isActive }) => (
              <>
                <link.icon className="w-5 h-5" />
                <p className="max-md:hidden">{link.name}</p>
                <span
                  className={`w-1.5 h-10 rounded-r absolute right-0
                              ${isActive ? "bg-[#F84565]" : ""}`}
                />
              </>
            )}
          </NavLink>
        ))}
      </div>
    </div>
  );
};

export default AdminSidebar;
