import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth, useClerk, useUser } from "@clerk/clerk-react";
import {
  ArrowLeftIcon,
  EyeIcon,
  Loader2Icon,
  LogOutIcon,
  ShieldCheckIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { assets } from "../../assets/assets";
import BlurCircle from "../../components/BlurCircle";
import { publicApi, useApi } from "../../lib/api";
import { useDemoAdmin } from "../../context/DemoAdminContext";

const AdminLogin = () => {
  const navigate = useNavigate();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { openSignIn, signOut } = useClerk();
  const api = useApi();
  const { isDemoAdmin, loginDemoAdmin, logoutDemoAdmin } = useDemoAdmin();

  const [demoEnabled, setDemoEnabled] = useState(true);
  const [checkingRole, setCheckingRole] = useState(false);
  const [notAdminMessage, setNotAdminMessage] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    publicApi("/api/admin/demo-status")
      .then((d) => setDemoEnabled(d.enabled !== false))
      .catch(() => setDemoEnabled(true));
  }, []);

  useEffect(() => {
    if (isDemoAdmin) {
      navigate("/admin", { replace: true });
      return;
    }
    if (!isLoaded || !isSignedIn) {
      setNotAdminMessage(false);
      return;
    }
    setCheckingRole(true);
    api("/api/admin/is-admin")
      .then((d) => {
        if (d.isAdmin) {
          navigate("/admin", { replace: true });
        } else {
          setNotAdminMessage(true);
        }
      })
      .catch(() => setNotAdminMessage(true))
      .finally(() => setCheckingRole(false));
  }, [isLoaded, isSignedIn, isDemoAdmin, api, navigate]);

  const handleRealAdminLogin = async () => {
    if (isDemoAdmin) {
      await logoutDemoAdmin();
    }
    openSignIn({ forceRedirectUrl: "/admin" });
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      await loginDemoAdmin();
      toast.success("Signed in as Demo Admin (Read-Only)");
      navigate("/admin", { replace: true });
    } catch (e) {
      toast.error(e.message || "Could not start Demo Admin session");
    } finally {
      setDemoLoading(false);
    }
  };

  const currentEmail = user?.primaryEmailAddress?.emailAddress || "";

  return (
    <div className="relative min-h-screen bg-[#09090B] text-white flex flex-col justify-between px-6 py-8 overflow-hidden">
      <BlurCircle top="-120px" left="-80px" />
      <BlurCircle bottom="-120px" right="-80px" />

      {/* Header */}
      <div className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link to="/">
          <img src={assets.logo} alt="FilmDoor" className="w-36 h-auto" />
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          Back to Site
        </Link>
      </div>

      {/* Centered Card */}
      <div className="relative z-10 w-full max-w-md mx-auto my-12">
        <div className="bg-[#141418]/90 backdrop-blur-md border border-white/10 rounded-2xl p-7 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#F84565]/15 border border-[#F84565]/30 flex items-center justify-center">
              <ShieldCheckIcon className="w-5 h-5 text-[#F84565]" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white">Admin Portal</h1>
              <p className="text-xs text-gray-400">
                FilmDoor Cinema Operations
              </p>
            </div>
          </div>

          <p className="text-sm text-gray-400 mt-4 leading-relaxed">
            Sign in with an authorized cinema administrator account to manage
            showtimes, bookings, and door check-in.
          </p>

          {/* Normal Admin Login Section */}
          <div className="mt-6 space-y-3">
            {checkingRole ? (
              <div className="flex items-center justify-center gap-2 py-3 text-sm text-gray-300 bg-white/[0.04] rounded-lg border border-white/10">
                <Loader2Icon className="w-4 h-4 animate-spin text-[#F84565]" />
                Checking admin permissions…
              </div>
            ) : isSignedIn && notAdminMessage ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 leading-relaxed">
                  Signed in as{" "}
                  <span className="font-medium text-white">
                    {currentEmail || "your account"}
                  </span>
                  , which does not have administrator privileges.
                </div>
                <button
                  type="button"
                  onClick={() => signOut({ redirectUrl: "/admin/login" })}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#F84565] hover:bg-[#D63854] text-white text-sm font-medium transition cursor-pointer"
                >
                  <LogOutIcon className="w-4 h-4" />
                  Sign Out &amp; Switch Account
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRealAdminLogin}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F84565] hover:bg-[#D63854] text-white text-sm font-medium transition cursor-pointer"
              >
                Sign In with Admin Account
              </button>
            )}
          </div>

          {/* 1-Click Read-Only Demo Admin Option */}
          {demoEnabled && (
            <>
              <div className="flex items-center gap-3 my-6">
                <span className="h-px flex-1 bg-white/10" />
                <span className="text-[11px] uppercase tracking-wider text-gray-500">
                  or explore safely
                </span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <button
                type="button"
                disabled={demoLoading}
                onClick={handleDemoLogin}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 hover:border-white/25 text-sm font-medium text-gray-100 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {demoLoading ? (
                  <>
                    <Loader2Icon className="w-4 h-4 animate-spin text-[#F84565]" />
                    Opening Demo Admin…
                  </>
                ) : (
                  <>
                    <EyeIcon className="w-4 h-4 text-amber-300" />
                    Try Demo Admin (Read-Only)
                  </>
                )}
              </button>

              <p className="text-[11px] text-gray-500 text-center mt-3 leading-relaxed">
                Instant 1-click preview for reviewers and hiring managers. View
                dashboards, shows, and bookings with mutations locked at the API
                layer.
              </p>
            </>
          )}
        </div>
      </div>

      <p className="relative z-10 text-center text-xs text-gray-500">
        FilmDoor Admin · Read-only sandbox enforced server-side
      </p>
    </div>
  );
};

export default AdminLogin;
