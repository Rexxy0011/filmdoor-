/**
 * Lightweight in-memory sliding-window IP rate limiter.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = "Too many requests. Please try again shortly.",
} = {}) {
  const hits = new Map();
  let lastPrune = Date.now();

  function getClientIp(req) {
    const xff = req.headers?.["x-forwarded-for"];
    if (typeof xff === "string" && xff.trim()) {
      return xff.split(",")[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || "unknown";
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const cutoff = now - windowMs;

    if (now - lastPrune > windowMs) {
      for (const [ip, timestamps] of hits.entries()) {
        const recent = timestamps.filter((t) => t > cutoff);
        if (recent.length) hits.set(ip, recent);
        else hits.delete(ip);
      }
      lastPrune = now;
    }

    const ip = getClientIp(req);
    const recent = (hits.get(ip) || []).filter((t) => t > cutoff);

    if (recent.length >= max) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recent[0] + windowMs - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message,
      });
    }

    recent.push(now);
    hits.set(ip, recent);
    next();
  };
}
