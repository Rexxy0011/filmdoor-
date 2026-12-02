import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { getZonePrice } from "../lib/seats.js";

let genaiClient = null;

function getClient() {
  if (!env.GEMINI_API_KEY) return null;
  if (!genaiClient) {
    genaiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return genaiClient;
}

const RECOMMENDATION_SCHEMA = {
  type: "object",
  properties: {
    partySize: {
      type: "integer",
      description:
        "Exact number of tickets requested by user (1 to 5). Return 0 if the user did NOT mention a group size or number of people.",
    },
    zone: {
      type: "string",
      enum: ["front", "center", "back", "unspecified"],
      description:
        "Preferred seating tier requested by user (front = Front Saver, center = Standard, back = VIP Recliner). Return 'unspecified' if the user did NOT mention a seat position or tier.",
    },
    summary: {
      type: "string",
      description:
        "One short, helpful sentence summarizing the matches or clearly explaining why nothing matched.",
    },
    picks: {
      type: "array",
      description:
        "0 to 3 best-matching bookable shows from the provided catalog. Return [] if nothing matches the requested city, movie title, budget, date, or if the input is gibberish or unrelated to movies.",
      items: {
        type: "object",
        properties: {
          showId: {
            type: "string",
            description: "Exact showId from the provided catalog",
          },
          reason: {
            type: "string",
            description:
              "One crisp sentence explaining why this movie and showtime fit the user's constraints",
          },
        },
        required: ["showId", "reason"],
      },
    },
  },
  required: ["partySize", "zone", "summary", "picks"],
};

function parsePartySize(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 1) return null;
  return Math.max(1, Math.min(5, Math.round(num)));
}

function normalizeZone(z) {
  return ["center", "back", "front"].includes(z) ? z : null;
}

function getCurrencySymbol() {
  if (env.STRIPE_CURRENCY === "gbp") return "£";
  if (env.STRIPE_CURRENCY === "eur") return "€";
  return "$";
}

function extractConstraints(query) {
  const q = query.toLowerCase();

  // Check raw requested seat count (including out-of-range numbers like 0 or 8)
  let rawPartySize = null;
  const partyMatch =
    /\b(\d+)\s*(?:people|friends|tickets|seats|guests|of us|persons)\b/.exec(
      q
    ) || /\bfor\s+(\d+)\b/.exec(q);
  if (partyMatch) rawPartySize = Number(partyMatch[1]);
  else if (/\b(solo|alone|just me|1 person)\b/.test(q)) rawPartySize = 1;
  else if (/\b(date|couple|two of us)\b/.test(q)) rawPartySize = 2;

  // Seat tier / zone
  let zone = null;
  if (/\b(back|vip|rear|recliner)\b/.test(q)) zone = "back";
  else if (/\b(front|close|saver)\b/.test(q)) zone = "front";
  else if (/\b(center|centre|middle|standard)\b/.test(q)) zone = "center";

  // Budget (avoid matching runtime like "under 2 hours")
  let maxTotal = null;
  const currencyBudget = /[£$€]\s*(\d+(?:\.\d+)?)\b/.exec(q);
  const underBudget =
    /\b(?:under|below|max|budget|less than)\s*[£$€]?\s*(\d+(?:\.\d+)?)(?!\s*(?:h|hr|hrs|hour|hours|min|mins|minute|minutes|people|friends|tickets|seats))\b/.exec(
      q
    );
  if (currencyBudget) maxTotal = Number(currencyBudget[1]);
  else if (underBudget) maxTotal = Number(underBudget[1]);

  // Cinema city hint
  let targetTheaterId = null;
  if (/\b(london|leicester)\b/.test(q)) targetTheaterId = "leicester-square";
  else if (/\b(manchester|deansgate)\b/.test(q))
    targetTheaterId = "deansgate-manchester";
  else if (/\b(edinburgh|lothian)\b/.test(q))
    targetTheaterId = "lothian-edinburgh";

  return { rawPartySize, zone, maxTotal, targetTheaterId };
}

/**
 * Fast deterministic guardrails for impossible inputs before calling Gemini.
 */
function prevalidateQuery(query, catalog) {
  const currency = getCurrencySymbol();

  if (!/[a-z]/i.test(query)) {
    return {
      partySize: null,
      zone: null,
      summary:
        "Try typing a movie, genre, city (London, Manchester, or Edinburgh), time, or budget.",
      picks: [],
      poweredBy: "validator",
    };
  }

  const { rawPartySize, zone, maxTotal, targetTheaterId } =
    extractConstraints(query);

  if (rawPartySize !== null && rawPartySize > 5) {
    return {
      partySize: null,
      zone,
      summary: `FilmDoor supports up to 5 seats per booking (you asked for ${rawPartySize}). Try searching for 5 seats or splitting into two bookings.`,
      picks: [],
      poweredBy: "validator",
    };
  }

  if (rawPartySize === 0) {
    return {
      partySize: null,
      zone,
      summary: "Please request at least 1 seat (up to 5 seats per booking).",
      picks: [],
      poweredBy: "validator",
    };
  }

  if (maxTotal !== null && catalog.length > 0) {
    const pool = targetTheaterId
      ? catalog.filter((c) => c.theaterId === targetTheaterId)
      : catalog;
    const effectiveCount = rawPartySize || 1;
    const prices = pool.map((c) =>
      getZonePrice(zone || "front", c.showPrice)
    );
    const minUnit = Math.min(...prices);
    const minTotal = Number((minUnit * effectiveCount).toFixed(2));
    if (maxTotal < minTotal) {
      const scope = targetTheaterId
        ? pool[0]?.theaterName || "that cinema"
        : "FilmDoor";
      const ticketLabel =
        zone === "back"
          ? "VIP Recliner tickets"
          : zone === "center"
          ? "Standard tickets"
          : "Tickets";
      return {
        partySize: rawPartySize,
        zone,
        summary: `No showtimes fit under ${currency}${maxTotal.toFixed(
          2
        )}. ${ticketLabel} at ${scope} start from ${currency}${minUnit.toFixed(
          2
        )} per seat${
          effectiveCount > 1
            ? ` (${currency}${minTotal.toFixed(2)} for ${effectiveCount} seats)`
            : ""
        }.`,
        picks: [],
        poweredBy: "validator",
      };
    }
  }

  return null;
}

/**
 * Constraint-aware fallback matcher when Gemini is unavailable.
 */
function fallbackRecommend({ query, catalog }) {
  const q = query.toLowerCase();
  const currencySymbol = getCurrencySymbol();
  const { rawPartySize, zone, maxTotal, targetTheaterId } =
    extractConstraints(query);
  const partySize =
    rawPartySize && rawPartySize >= 1 && rawPartySize <= 5
      ? rawPartySize
      : null;

  // Extract max runtime
  let maxRuntime = null;
  const hrMatch = /\bunder\s*(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/.exec(q);
  if (hrMatch) maxRuntime = Math.round(Number(hrMatch[1]) * 60);
  else if (/\b(short|quick)\b/.test(q)) maxRuntime = 110;

  // Day/time preference
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const tmrw = new Date(now);
  tmrw.setDate(now.getDate() + 1);
  const tmrwKey = `${tmrw.getFullYear()}-${String(tmrw.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(tmrw.getDate()).padStart(2, "0")}`;

  const wantsTonight = /\b(tonight|today)\b/.test(q);
  const wantsTomorrow = /\btomorrow\b/.test(q);
  const wantsEvening = /\b(tonight|evening|night|late)\b/.test(q);
  const wantsAfternoon = /\b(afternoon|matinee|early)\b/.test(q);
  const wantsTopRated = /\b(best|highest|top|rated|good)\b/.test(q);
  const wantsCheap = /\b(cheap|cheapest|affordable|budget)\b/.test(q);

  const genreKeywords = [
    ["sci-fi", ["science fiction", "sci-fi", "scifi", "space"]],
    ["horror", ["horror", "scary", "spooky", "creepy"]],
    ["thriller", ["thriller", "suspense", "mystery"]],
    ["action", ["action", "adventure", "fight"]],
    ["family", ["family", "kids", "animation", "animated"]],
    ["comedy", ["comedy", "funny", "laugh"]],
    ["drama", ["drama", "emotional", "deep"]],
    ["romance", ["romance", "romantic", "date", "love"]],
    ["fantasy", ["fantasy", "magic"]],
  ];
  const matchedGenres = genreKeywords
    .filter(([, terms]) => terms.some((t) => q.includes(t)))
    .flatMap(([, terms]) => terms);

  const effectiveCount = partySize || 1;
  const hasBroadIntent =
    wantsTonight ||
    wantsTomorrow ||
    wantsEvening ||
    wantsAfternoon ||
    wantsTopRated ||
    wantsCheap ||
    !!targetTheaterId ||
    maxTotal !== null ||
    maxRuntime !== null ||
    partySize !== null ||
    zone !== null;

  const stopWords = new Set([
    "movie",
    "movies",
    "film",
    "films",
    "show",
    "shows",
    "seat",
    "seats",
    "ticket",
    "tickets",
    "cinema",
    "theater",
    "theatre",
    "tonight",
    "today",
    "tomorrow",
    "evening",
    "afternoon",
    "under",
    "below",
    "with",
    "want",
    "find",
    "book",
    "best",
    "highest",
    "rated",
    "front",
    "back",
    "center",
    "centre",
    "standard",
    "london",
    "manchester",
    "edinburgh",
  ]);
  const queryWords = q
    .split(/\W+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  const scored = catalog
    .filter((item) => {
      if (item.availableCount < effectiveCount) return false;
      if (targetTheaterId && item.theaterId !== targetTheaterId) return false;
      const unit = zone ? getZonePrice(zone, item.showPrice) : item.showPrice;
      if (maxTotal !== null && unit * effectiveCount > maxTotal) return false;
      return true;
    })
    .map((item) => {
      let relevance = 0;
      const unit = zone ? getZonePrice(zone, item.showPrice) : item.showPrice;
      const total = unit * effectiveCount;
      const dt = new Date(item.showDateTime);
      const hour = dt.getHours();
      const hay = `${item.title} ${item.genres.join(" ")} ${
        item.overview
      }`.toLowerCase();

      if (matchedGenres.length) {
        const hits = matchedGenres.filter((term) => hay.includes(term)).length;
        relevance += hits * 18;
      }

      for (const w of queryWords) {
        if (hay.includes(w)) relevance += 8;
      }

      let score = relevance;
      if (maxRuntime != null && item.runtime) {
        score += item.runtime <= maxRuntime ? 12 : -20;
      }
      if (wantsTonight && item.dateKey === todayKey) score += 14;
      if (wantsTomorrow && item.dateKey === tmrwKey) score += 14;
      if (wantsEvening && hour >= 18) score += 10;
      if (wantsAfternoon && hour >= 12 && hour < 18) score += 10;
      if (wantsTopRated) score += (item.voteAverage || 0) * 3;
      if (wantsCheap) score += Math.max(0, 25 - unit);

      score += (item.voteAverage || 0) * 1.2;

      return { item, score, relevance, total, unit };
    })
    .filter((entry) => {
      // If user typed specific terms without broad intent, require a real text/genre hit
      if (!hasBroadIntent && entry.relevance <= 0) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score);

  const pickedMovies = new Set();
  const top = [];
  for (const entry of scored) {
    if (pickedMovies.has(entry.item.movieId)) continue;
    pickedMovies.add(entry.item.movieId);
    const { item, total, unit } = entry;
    const parts = [];
    if (item.genres.length) parts.push(item.genres.slice(0, 2).join(" / "));
    if (item.voteAverage) parts.push(`rated ${item.voteAverage.toFixed(1)}`);
    if (item.runtime)
      parts.push(`${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m`);
    parts.push(
      partySize
        ? `${currencySymbol}${total.toFixed(2)} total for ${partySize}`
        : `${currencySymbol}${unit.toFixed(2)} per seat`
    );
    top.push({
      showId: item.showId,
      reason: `${parts.join(", ")}. ${item.availableCount} open seats.`,
    });
    if (top.length >= 3) break;
  }

  if (!top.length) {
    return {
      partySize,
      zone,
      summary:
        "No matching showtimes found. Try a genre, movie title, time, budget, or one of our UK cinemas (London, Manchester, or Edinburgh).",
      picks: [],
      poweredBy: "smart-matcher",
    };
  }

  return {
    partySize,
    zone,
    summary: partySize
      ? `Found ${top.length} bookable showtime(s) for ${partySize} ${
          partySize === 1 ? "seat" : "seats"
        }.`
      : `Found ${top.length} matching upcoming showtime(s).`,
    picks: top,
    poweredBy: "smart-matcher",
  };
}

export async function recommendShows({ query, catalog, nowIso }) {
  const earlyExit = prevalidateQuery(query, catalog);
  if (earlyExit) return earlyExit;

  const ai = getClient();
  if (!ai) {
    return fallbackRecommend({ query, catalog });
  }

  const { targetTheaterId: hintedTheater } = extractConstraints(query);

  let candidatePool = catalog;
  if (hintedTheater) {
    const matching = catalog.filter((c) => c.theaterId === hintedTheater);
    if (matching.length) candidatePool = matching;
  }

  // Keep prompt compact: up to 45 upcoming shows covering all active movies
  const seenPerMovie = new Map();
  const compactSource = [];
  for (const c of candidatePool) {
    const n = seenPerMovie.get(c.movieId) || 0;
    if (n >= 3) continue;
    seenPerMovie.set(c.movieId, n + 1);
    compactSource.push(c);
    if (compactSource.length >= 45) break;
  }

  const compactCatalog = compactSource.map((c) => ({
    showId: c.showId,
    title: c.title,
    cinema: c.theaterName,
    city: c.theaterCity,
    screen: c.screen,
    genres: c.genres,
    rating: Number((c.voteAverage || 0).toFixed(1)),
    runtimeMin: c.runtime || null,
    date: c.dateKey,
    time: c.localTime,
    pricePerSeat: c.showPrice,
    openSeats: c.availableCount,
    overview: (c.overview || "").slice(0, 140),
  }));

  try {
    const candidateModels = [
      ...new Set([
        env.GEMINI_MODEL,
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
      ]),
    ];

    let response = null;
    let usedModel = env.GEMINI_MODEL;
    let lastErr = null;

    for (const model of candidateModels) {
      try {
        response = await ai.interactions.create(
          {
            model,
            store: false,
            system_instruction:
              "You are FilmDoor's UK movie booking assistant. FilmDoor operates ONLY in London (Leicester Square), Manchester (Deansgate), and Edinburgh (Lothian Road). Max 5 seats per booking. Seat tiers adjust base pricePerSeat: front (Front Saver) is -1.50, center (Standard) is base, back (VIP Recliner) is +3.00. Pick 0 to 3 best-matching bookable shows strictly from availableShows. NEVER invent showIds. If the user asks for an unsupported city, a specific movie not in availableShows, an impossible budget or date, gibberish, or anything unrelated to booking movies, return picks: [] and write one short helpful summary explaining why. Do NOT assume 2 seats if the user did not mention a group size (return partySize: 0). Return zone: 'unspecified' if no seat position was mentioned. Never use em-dashes or en-dashes.",
            input: JSON.stringify({
              currentTime: nowIso,
              userRequest: query,
              availableShows: compactCatalog,
            }),
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: RECOMMENDATION_SCHEMA,
            },
          },
          { retries: { strategy: "none" } }
        );
        usedModel = model;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`[gemini] Model ${model} unavailable: ${err.message}`);
      }
    }

    if (!response) throw lastErr || new Error("No Gemini model responded");

    const parsed = JSON.parse(response.output_text || "{}");
    const validByShowId = new Set(catalog.map((c) => c.showId));
    const rawPicks = Array.isArray(parsed.picks) ? parsed.picks : [];
    const validPicks = rawPicks
      .filter((p) => p?.showId && validByShowId.has(p.showId))
      .slice(0, 3);

    // Only fall back if Gemini tried to return picks but all showIds were invalid
    if (rawPicks.length > 0 && validPicks.length === 0) {
      return fallbackRecommend({ query, catalog });
    }

    return {
      partySize: parsePartySize(parsed.partySize),
      zone: normalizeZone(parsed.zone),
      summary:
        parsed.summary ||
        (validPicks.length
          ? `Here are the best matches for "${query}".`
          : "No matching showtimes found for that request."),
      picks: validPicks,
      poweredBy: usedModel,
    };
  } catch (err) {
    console.warn(`[gemini] Falling back to local matcher: ${err.message}`);
    return fallbackRecommend({ query, catalog });
  }
}
