import { getAuth } from "@clerk/express";

function safeGetClerkAuth(req) {
  try {
    return getAuth(req);
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  if (req.user?.isDemo === true) {
    req.userId = req.user.userId;
    return next();
  }

  const auth = safeGetClerkAuth(req);
  if (!auth?.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.userId = auth.userId;
  req.auth = auth;
  req.user = { userId: auth.userId, isDemo: false };
  next();
}
