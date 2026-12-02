import { useAuth } from "@clerk/clerk-react";
import { useCallback } from "react";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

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

export function publicApi(path, opts) {
  return request(path, opts);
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
