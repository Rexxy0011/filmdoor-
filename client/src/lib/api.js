import { useAuth } from "@clerk/clerk-react";
import { useCallback } from "react";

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

async function request(path, { method = "GET", body, token, raw = false } = {}) {
  const headers = {};
  if (!raw) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP ${res.status}`);
    }
    return res.blob();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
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
      const token = isSignedIn ? await getToken() : null;
      return request(path, { ...opts, token });
    },
    [getToken, isSignedIn]
  );
}
