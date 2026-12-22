import React, { useCallback, useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  CameraIcon,
  CameraOffIcon,
  CheckCircle2Icon,
  AlertTriangleIcon,
  XCircleIcon,
  ScanLineIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import Title from "./Title";
import {
  isDemoReadOnlyError,
  showDemoReadOnlyToast,
  useApi,
} from "../../lib/api";
import { dateFormat } from "../../lib/dateFormat";

const SCANNER_REGION_ID = "filmdoor-qr-reader";

const CheckIn = () => {
  const api = useApi();
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const scannerRef = useRef(null);
  const lastScannedRef = useRef({ code: "", time: 0 });

  const verifyCode = useCallback(
    async (rawCode) => {
      const code = String(rawCode || "").trim();
      if (!code) return;

      // Debounce duplicate camera reads of the same QR code within 3 seconds
      const now = Date.now();
      if (
        lastScannedRef.current.code === code &&
        now - lastScannedRef.current.time < 3000
      ) {
        return;
      }
      lastScannedRef.current = { code, time: now };

      setChecking(true);
      try {
        const res = await api("/api/admin/check-in", {
          method: "POST",
          body: { ticketCode: code },
        });
        setResult(res);
        setHistory((prev) => [
          { ...res, code, scannedAt: new Date() },
          ...prev.slice(0, 14),
        ]);
        if (res.valid) {
          toast.success("Valid ticket, checked in.");
        } else {
          toast.error(res.message || "Ticket rejected");
        }
      } catch (e) {
        if (isDemoReadOnlyError(e)) {
          showDemoReadOnlyToast(e);
          setResult({
            valid: false,
            status: "demo_read_only",
            message:
              e.message || "Demo Admin mode is read-only. Changes are disabled.",
          });
        } else {
          const errRes = {
            valid: false,
            status: "invalid",
            message: e.message || "Invalid ticket",
          };
          setResult(errRes);
          setHistory((prev) => [
            { ...errRes, code, scannedAt: new Date() },
            ...prev.slice(0, 14),
          ]);
          toast.error(errRes.message);
        }
      } finally {
        setChecking(false);
      }
    },
    [api]
  );

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  const startCamera = async () => {
    if (scanning) return;
    try {
      const qr = new Html5Qrcode(SCANNER_REGION_ID);
      scannerRef.current = qr;
      setScanning(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          verifyCode(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      toast.error(err?.message || "Could not access camera");
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    verifyCode(manualCode);
    setManualCode("");
  };

  return (
    <>
      <Title text1="Door" text2="Check-In" />
      <p className="text-sm text-gray-400 mt-2">
        Scan customer QR passes with your camera or enter the signed ticket code
        manually.
      </p>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-5xl">
        {/* Scanner + Manual Input */}
        <div className="bg-[#1f1f26] border border-gray-700 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <p className="font-medium flex items-center gap-2">
              <ScanLineIcon className="w-4 h-4 text-[#F84565]" />
              Camera QR Scanner
            </p>
            {!scanning ? (
              <button
                type="button"
                onClick={startCamera}
                className="flex items-center gap-1.5 text-xs bg-[#F84565] hover:bg-[#D63854] px-4 py-1.5 rounded-full cursor-pointer transition"
              >
                <CameraIcon className="w-3.5 h-3.5" />
                Start Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="flex items-center gap-1.5 text-xs bg-gray-700 hover:bg-gray-600 px-4 py-1.5 rounded-full cursor-pointer transition"
              >
                <CameraOffIcon className="w-3.5 h-3.5" />
                Stop Camera
              </button>
            )}
          </div>

          <div
            id={SCANNER_REGION_ID}
            className="w-full min-h-[240px] rounded-lg bg-black/50 border border-dashed border-gray-700 flex items-center justify-center overflow-hidden text-xs text-gray-500"
          >
            {!scanning && "Click Start Camera to scan QR passes"}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="text-xs text-gray-300">
              Manual Ticket Code Entry
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="FD-..."
                className="flex-1 bg-[#141418] border border-gray-700 rounded-md px-3 py-2 text-sm font-mono outline-none focus:border-[#F84565]"
              />
              <button
                type="submit"
                disabled={checking || !manualCode.trim()}
                className="bg-[#F84565] hover:bg-[#D63854] px-5 py-2 rounded-md text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                {checking ? "Checking…" : "Verify"}
              </button>
            </div>
          </form>
        </div>

        {/* Verification Result + Recent Scans */}
        <div className="space-y-5">
          {result ? (
            <div
              className={`rounded-xl p-5 border ${
                result.valid
                  ? "bg-emerald-500/10 border-emerald-500/40"
                  : result.status === "already_used" ||
                    result.status === "demo_read_only"
                  ? "bg-amber-500/10 border-amber-500/40"
                  : "bg-red-500/10 border-red-500/40"
              }`}
            >
              <div className="flex items-center gap-3">
                {result.valid ? (
                  <CheckCircle2Icon className="w-8 h-8 text-emerald-400 flex-shrink-0" />
                ) : result.status === "already_used" ||
                  result.status === "demo_read_only" ? (
                  <AlertTriangleIcon className="w-8 h-8 text-amber-400 flex-shrink-0" />
                ) : (
                  <XCircleIcon className="w-8 h-8 text-red-400 flex-shrink-0" />
                )}
                <div>
                  <p className="font-semibold text-base">{result.message}</p>
                  {result.checkedInAt && (
                    <p className="text-xs text-gray-300 mt-0.5">
                      Timestamp: {dateFormat(result.checkedInAt)}
                    </p>
                  )}
                </div>
              </div>

              {result.ticket && (
                <div className="mt-4 pt-4 border-t border-white/10 text-sm space-y-1.5">
                  <p>
                    <span className="text-gray-400">Guest: </span>
                    {result.ticket.customerName}
                  </p>
                  <p>
                    <span className="text-gray-400">Movie: </span>
                    {result.ticket.movieTitle}
                  </p>
                  {result.ticket.theaterName && (
                    <p>
                      <span className="text-gray-400">Cinema: </span>
                      {result.ticket.theaterName}
                      {result.ticket.screen ? ` (${result.ticket.screen})` : ""}
                    </p>
                  )}
                  {result.ticket.showDateTime && (
                    <p>
                      <span className="text-gray-400">Showtime: </span>
                      {dateFormat(result.ticket.showDateTime)}
                    </p>
                  )}
                  <p>
                    <span className="text-gray-400">Seats: </span>
                    <span className="font-semibold">
                      {(result.ticket.seats || []).join(", ")}
                    </span>
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl p-8 bg-[#1f1f26] border border-gray-700 text-center text-sm text-gray-400">
              Scan or enter a ticket code to validate entry.
            </div>
          )}

          <div className="bg-[#1f1f26] border border-gray-700 rounded-xl p-5">
            <p className="font-medium text-sm mb-3">Recent Scans</p>
            {history.length === 0 ? (
              <p className="text-xs text-gray-400">No scans this session yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {history.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-xs bg-black/30 rounded-md px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {item.ticket?.customerName || item.code}
                      </p>
                      <p className="text-gray-400 truncate">
                        {item.ticket?.seats?.length
                          ? `Seats ${item.ticket.seats.join(", ")}`
                          : item.message}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        item.valid
                          ? "bg-emerald-500/20 text-emerald-300"
                          : item.status === "already_used"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default CheckIn;
