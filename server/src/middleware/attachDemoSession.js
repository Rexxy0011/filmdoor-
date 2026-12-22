import { extractDemoTokenFromRequest } from "../lib/demoAdmin.js";

/**
 * Attaches `req.user` (with `isDemo: true`) when a valid, unexpired,
 * server-signed Demo Admin JWT is provided via Authorization header or cookie.
 */
export function attachDemoSession(req, _res, next) {
  const payload = extractDemoTokenFromRequest(req);
  if (payload) {
    req.user = {
      userId: payload.sub,
      email: payload.email,
      name: payload.name,
      role: "admin",
      isDemo: true,
    };
    req.userId = payload.sub;
    req.isDemo = true;
  }
  next();
}
