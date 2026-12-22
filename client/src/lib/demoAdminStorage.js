const STORAGE_KEY = "filmdoor_demo_admin_session";
export const DEMO_ADMIN_EVENT = "filmdoor:demo-admin-changed";

function notifyChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DEMO_ADMIN_EVENT));
  }
}

export function getDemoAdminSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed?.token ||
      !parsed?.user?.isDemo ||
      (parsed.expiresAt && Date.now() >= parsed.expiresAt)
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setDemoAdminSession(session) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
  notifyChange();
}

export function clearDemoAdminSession() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notifyChange();
}
