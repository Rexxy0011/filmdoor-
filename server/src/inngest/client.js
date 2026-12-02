import { Inngest } from "inngest";
import { env } from "../config/env.js";

export const inngest = new Inngest({
  id: "filmdoor",
  eventKey: env.INNGEST_EVENT_KEY || undefined,
});

/**
 * Emits an Inngest event. If Inngest is not configured / local dev server isn't
 * running, gracefully executes an optional local fallback so core notifications
 * still run without failing the API request.
 */
export async function emitEvent(name, data, fallbackFn) {
  try {
    await inngest.send({ name, data });
    return true;
  } catch (err) {
    console.warn(
      `[inngest] Could not send "${name}" (${err.message}); using local fallback`
    );
    if (typeof fallbackFn === "function") {
      Promise.resolve()
        .then(() => fallbackFn())
        .catch((e) => console.error(`[inngest:fallback] ${name} failed:`, e));
    }
    return false;
  }
}
