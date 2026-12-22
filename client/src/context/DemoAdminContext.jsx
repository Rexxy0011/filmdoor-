import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { API_BASE } from "../lib/api";
import {
  clearDemoAdminSession,
  DEMO_ADMIN_EVENT,
  getDemoAdminSession,
  setDemoAdminSession,
} from "../lib/demoAdminStorage";

const DemoAdminContext = createContext({
  demoSession: null,
  isDemoAdmin: false,
  demoUser: null,
  loginDemoAdmin: async () => {},
  logoutDemoAdmin: async () => {},
});

export const DemoAdminProvider = ({ children }) => {
  const [demoSession, setDemoSession] = useState(() => getDemoAdminSession());

  useEffect(() => {
    const sync = () => setDemoSession(getDemoAdminSession());
    window.addEventListener(DEMO_ADMIN_EVENT, sync);
    return () => window.removeEventListener(DEMO_ADMIN_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!demoSession?.expiresAt) return;
    const remaining = demoSession.expiresAt - Date.now();
    if (remaining <= 0) {
      clearDemoAdminSession();
      return;
    }
    const timer = setTimeout(() => {
      clearDemoAdminSession();
    }, remaining);
    return () => clearTimeout(timer);
  }, [demoSession?.expiresAt]);

  const loginDemoAdmin = useCallback(async () => {
    const res = await fetch(`${API_BASE}/api/admin/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      const err = new Error(
        data.message || data.error || "Demo Admin login is currently unavailable"
      );
      err.status = res.status;
      err.code = data.code || null;
      throw err;
    }
    const nextSession = {
      token: data.token,
      user: data.user,
      expiresAt: data.expiresAt || Date.now() + 2 * 60 * 60 * 1000,
    };
    setDemoAdminSession(nextSession);
    setDemoSession(nextSession);
    return nextSession;
  }, []);

  const logoutDemoAdmin = useCallback(async () => {
    clearDemoAdminSession();
    setDemoSession(null);
    await fetch(`${API_BASE}/api/admin/demo-logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      demoSession,
      isDemoAdmin: Boolean(demoSession?.token && demoSession?.user?.isDemo),
      demoUser: demoSession?.user || null,
      loginDemoAdmin,
      logoutDemoAdmin,
    }),
    [demoSession, loginDemoAdmin, logoutDemoAdmin]
  );

  return (
    <DemoAdminContext.Provider value={value}>
      {children}
    </DemoAdminContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useDemoAdmin() {
  return useContext(DemoAdminContext);
}
