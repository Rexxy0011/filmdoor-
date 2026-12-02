import { clerkClient, getAuth } from "@clerk/express";

export async function requireAdmin(req, res, next) {
  try {
    const auth = getAuth(req);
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
    next();
  } catch (e) {
    next(e);
  }
}
