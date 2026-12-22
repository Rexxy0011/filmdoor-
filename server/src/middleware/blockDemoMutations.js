export const DEMO_READ_ONLY_RESPONSE = {
  success: false,
  code: "DEMO_READ_ONLY",
  message: "Demo Admin mode is read-only. Changes are disabled.",
};

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const ALLOWED_DEMO_MUTATION_PATHS = new Set([
  "/api/admin/demo-login",
  "/api/admin/demo-logout",
]);

const BLOCKED_SIDE_EFFECT_GET_PATTERNS = [
  /^\/api\/cron\//,
  /^\/api\/bookings\/verify\//,
];

function getNormalizedPath(req) {
  const full = `${req.baseUrl || ""}${req.path || ""}`;
  return full.replace(/\/+$/, "") || "/";
}

/**
 * Reusable Express middleware enforcing strict read-only access whenever the
 * authenticated session belongs to a Demo Admin (`req.user?.isDemo === true`).
 * Real admin and customer sessions pass through untouched.
 */
export function blockDemoMutations(req, res, next) {
  if (req.user?.isDemo !== true) {
    return next();
  }

  const method = String(req.method || "GET").toUpperCase();
  const fullPath = getNormalizedPath(req);

  if (ALLOWED_DEMO_MUTATION_PATHS.has(fullPath)) {
    return next();
  }

  if (READ_ONLY_METHODS.has(method)) {
    const isSideEffectGet = BLOCKED_SIDE_EFFECT_GET_PATTERNS.some((re) =>
      re.test(fullPath)
    );
    if (!isSideEffectGet) {
      return next();
    }
  }

  return res.status(403).json(DEMO_READ_ONLY_RESPONSE);
}
