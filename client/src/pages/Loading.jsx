import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useApi } from "../lib/api";
import { useAuth } from "@clerk/clerk-react";

const Loading = () => {
  const { nextUrl } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isLoaded, isSignedIn } = useAuth();
  const api = useApi();
  const [message, setMessage] = useState("Finalizing your Stripe payment…");

  useEffect(() => {
    if (!isLoaded) return;
    const sessionId = searchParams.get("session_id");
    const go = () => navigate(`/${nextUrl || ""}`, { replace: true });

    if (!sessionId || !isSignedIn) {
      const t = setTimeout(go, 2000);
      return () => clearTimeout(t);
    }

    api(`/api/bookings/verify/${encodeURIComponent(sessionId)}`)
      .then((d) => {
        setMessage(
          d.paid
            ? "Payment confirmed. Generating your QR pass..."
            : "Payment not completed yet"
        );
      })
      .catch(() => setMessage("Could not verify payment"))
      .finally(() => setTimeout(go, 1200));
  }, [isLoaded, isSignedIn, nextUrl, navigate, searchParams, api]);

  return (
    <div className="flex flex-col justify-center items-center h-screen gap-4">
      <div className="animate-spin rounded-full h-14 w-14 border-2 border-t-[#F84565]" />
      <p className="text-gray-300">{message}</p>
    </div>
  );
};

export default Loading;
