import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@clerk/clerk-react";
import { useApi } from "../lib/api";
import { useDemoAdmin } from "../context/DemoAdminContext";
import Loading from "./Loading";

const RequireAdmin = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth();
  const { isDemoAdmin, logoutDemoAdmin } = useDemoAdmin();
  const api = useApi();
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!isDemoAdmin && !isLoaded) return;
    if (!isDemoAdmin && !isSignedIn) {
      setStatus("denied");
      return;
    }

    let active = true;
    setStatus("loading");
    api("/api/admin/is-admin")
      .then((d) => {
        if (!active) return;
        if (d.isAdmin) {
          setStatus("ok");
        } else {
          if (isDemoAdmin) logoutDemoAdmin();
          setStatus("denied");
        }
      })
      .catch(() => {
        if (!active) return;
        if (isDemoAdmin) logoutDemoAdmin();
        setStatus("denied");
      });

    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn, isDemoAdmin, api, logoutDemoAdmin]);

  if (status === "loading") return <Loading />;
  if (status === "denied") return <Navigate to="/admin/login" replace />;
  return children;
};

export default RequireAdmin;
