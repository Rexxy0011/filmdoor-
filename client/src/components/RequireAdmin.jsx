import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@clerk/clerk-react";
import { useApi } from "../lib/api";
import Loading from "./Loading";

const RequireAdmin = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setStatus("denied");
      return;
    }
    api("/api/admin/is-admin")
      .then((d) => setStatus(d.isAdmin ? "ok" : "denied"))
      .catch(() => setStatus("denied"));
  }, [isLoaded, isSignedIn, api]);

  if (status === "loading") return <Loading />;
  if (status === "denied") return <Navigate to="/" replace />;
  return children;
};

export default RequireAdmin;
