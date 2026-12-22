import { useAuth } from "@clerk/clerk-react";
import { useCallback } from "react";
import toast from "react-hot-toast";
import {
  clearDemoAdminSession,
  getDemoAdminSession,
} from "./demoAdminStorage";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

const PUBLIC_CACHE_TTL_MS = 3 * 60 * 1000;
const publicCache = new Map();
const inflightPublic = new Map();

function isCacheablePublicGet(path, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  if (method !== "GET" || opts.raw) return false;
  // Never cache live seat availability
  if (path.includes("/seats/")) return false;
  return true;
}

export function getCachedPublicApi(path) {
  const hit = publicCache.get(path);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    publicCache.delete(path);
    return null;
  }
  return hit.data;
}

export function isDemoReadOnlyError(err) {
  return Boolean(err?.status === 403 && err?.code === "DEMO_READ_ONLY");
}

export function showDemoReadOnlyToast(err) {
  toast(
    err?.message || "Demo Admin mode is read-only. Changes are disabled.",
    {
      id: "demo-read-only",
      duration: 3500,
      style: {
        background: "#18181B",
        color: "#FDE68A",
        border: "1px solid rgba(245, 158, 11, 0.4)",
        fontSize: "13px",
      },
    }
  );
}

async function request(
  path,
  { method = "GET", body, token, raw = false, credentials } = {}
) {
  const headers = {};
  if (!raw) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const err = new Error(
        errData.message || errData.error || `HTTP ${res.status}`
      );
      err.status = res.status;
      err.code = errData.code || null;
      err.data = errData;
      throw err;
    }
    return res.blob();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.code || null;
    err.data = data;
    throw err;
  }
  return data;
}

export function publicApi(path, opts = {}) {
  if (!isCacheablePublicGet(path, opts)) {
    return request(path, opts);
  }

  const cached = getCachedPublicApi(path);
  if (cached) {
    return Promise.resolve(cached);
  }

  if (inflightPublic.has(path)) {
    return inflightPublic.get(path);
  }

  const promise = request(path, opts)
    .then((data) => {
      publicCache.set(path, {
        data,
        expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
      });
      return data;
    })
    .finally(() => {
      inflightPublic.delete(path);
    });

  inflightPublic.set(path, promise);
  return promise;
}

export function useApi() {
  const { getToken, isSignedIn } = useAuth();
  return useCallback(
    async (path, opts = {}) => {
      const demoSession = getDemoAdminSession();
      const useDemoToken =
        Boolean(demoSession?.token) &&
        (path.startsWith("/api/admin") || !isSignedIn);

      let token = null;
      if (useDemoToken) {
        token = demoSession.token;
      } else if (isSignedIn) {
        token = await getToken();
      }

      try {
        return await request(path, {
          ...opts,
          token,
          credentials: useDemoToken ? "include" : opts.credentials,
        });
      } catch (err) {
        if (useDemoToken && err.status === 401) {
          clearDemoAdminSession();
        }
        throw err;
      }
    },
    [getToken, isSignedIn]
  );
}
