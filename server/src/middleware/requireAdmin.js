import { clerkClient, getAuth } from "@clerk/express";
import { env } from "../config/env.js";

function safeGetClerkAuth(req) {
  try {
    return getAuth(req);
  } catch {
    return null;
  }
}

export async function requireAdmin(req, res, next) {
  try {
    if (
      env.ENABLE_DEMO_ADMIN &&
      req.user?.isDemo === true &&
      req.user?.role === "admin"
    ) {
      req.userId = req.user.userId;
      return next();
    }

    const auth = safeGetClerkAuth(req);
    if (!auth?.userId) return res.status(401).json({ error: "Unauthorized" });

    const role =
      auth.sessionClaims?.publicMetadata?.role ||
      auth.sessionClaims?.metadata?.role;

    let isAdmin = role === "admin";
    if (!isAdmin) {
      const user = await clerkClient.users.getUser(auth.userId);
      isAdmin = user.publicMetadata?.role === "admin";
    }
    if (!isAdmin) return res.status(403).json({ error: "Forbidden" });

    req.userId = auth.userId;
    req.auth = auth;
    req.user = { userId: auth.userId, role: "admin", isDemo: false };
    next();
  } catch (e) {
    next(e);
  }
}
