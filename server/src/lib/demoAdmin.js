import crypto from "crypto";
import { env } from "../config/env.js";
import { adminUsers, FieldValue } from "../config/db.js";

export const DEMO_COOKIE_NAME = "filmdoor_demo_token";
export const DEMO_ADMIN_ID = "demo-admin";
const DEMO_TOKEN_PURPOSE = "filmdoor-demo-admin";

let cachedDemoRecord = null;
let cachedDemoRecordExpiresAt = 0;

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str) {
  let normalized = String(str).replace(/-/g, "+").replace(/_/g, "/");
  while (normalized.length % 4) normalized += "=";
  return Buffer.from(normalized, "base64").toString("utf8");
}

function signHmac(data) {
  return base64UrlEncode(
    crypto
      .createHmac("sha256", env.DEMO_ADMIN_JWT_SECRET)
      .update(data)
      .digest()
  );
}

/**
 * Finds or lazily creates the sandboxed Demo Admin record in Firestore
 * (`adminUsers/demo-admin`) without touching any real admin accounts.
 */
export async function ensureDemoAdminRecord() {
  if (cachedDemoRecord && Date.now() < cachedDemoRecordExpiresAt) {
    return cachedDemoRecord;
  }

  const ref = adminUsers().doc(DEMO_ADMIN_ID);
  const snap = await ref.get();

  if (!snap.exists) {
    await ref.set({
      email: env.DEMO_ADMIN_EMAIL,
      name: "Demo Admin",
      role: "admin",
      isDemo: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    const data = snap.data();
    // Never allow a non-demo record to be impersonated as demo
    if (data?.isDemo !== true) {
      throw new Error("Demo admin account record is misconfigured");
    }
  }

  cachedDemoRecord = {
    id: DEMO_ADMIN_ID,
    email: env.DEMO_ADMIN_EMAIL,
    name: "Demo Admin",
    role: "admin",
    isDemo: true,
  };
  cachedDemoRecordExpiresAt = Date.now() + 10 * 60 * 1000;
  return cachedDemoRecord;
}

export function signDemoAdminToken(profile) {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(300, Math.min(86400, env.DEMO_ADMIN_TTL_SECONDS));
  const expSec = nowSec + ttlSec;

  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: profile.id,
      email: profile.email,
      name: profile.name,
      role: "admin",
      isDemo: true,
      purpose: DEMO_TOKEN_PURPOSE,
      iat: nowSec,
      exp: expSec,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signature = signHmac(signingInput);
  return {
    token: `${signingInput}.${signature}`,
    expiresAt: expSec * 1000,
    maxAgeSeconds: ttlSec,
  };
}

export function verifyDemoAdminToken(token) {
  if (!env.ENABLE_DEMO_ADMIN) return null;
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  const expectedSig = signHmac(`${headerB64}.${payloadB64}`);
  const actualBuf = Buffer.from(sigB64, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64));
    if (header.alg !== "HS256") return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (payload.purpose !== DEMO_TOKEN_PURPOSE) return null;
    if (payload.isDemo !== true || payload.role !== "admin") return null;
    if (payload.sub !== DEMO_ADMIN_ID) return null;

    return payload;
  } catch {
    return null;
  }
}

function parseCookie(cookieHeader, targetName) {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === targetName) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Resolves a verified Demo Admin payload from Authorization Bearer or cookie.
 * If an explicit Authorization header is present and is NOT a demo token (e.g.
 * a real Clerk JWT), we return null without falling back to any stale cookie.
 */
export function extractDemoTokenFromRequest(req) {
  if (!env.ENABLE_DEMO_ADMIN) return null;

  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string" && authHeader.trim()) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) return null;
    return verifyDemoAdminToken(match[1].trim());
  }

  const cookieToken = parseCookie(req.headers?.cookie, DEMO_COOKIE_NAME);
  if (!cookieToken) return null;
  return verifyDemoAdminToken(cookieToken);
}

function isSecureRequest(req) {
  return Boolean(
    process.env.VERCEL ||
      process.env.NODE_ENV === "production" ||
      req.secure ||
      req.headers?.["x-forwarded-proto"] === "https"
  );
}

export function setDemoAuthCookie(res, req, token, maxAgeSeconds) {
  const secure = isSecureRequest(req);
  const parts = [
    `${DEMO_COOKIE_NAME}=${encodeURIComponent(token)}`,
    `Max-Age=${maxAgeSeconds}`,
    "Path=/",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearDemoAuthCookie(res, req) {
  const secure = isSecureRequest(req);
  const parts = [
    `${DEMO_COOKIE_NAME}=`,
    "Max-Age=0",
    "Path=/",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}
