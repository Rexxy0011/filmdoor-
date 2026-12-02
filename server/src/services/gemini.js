import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";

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
      description: "One short sentence summarizing how these picks match the user's request",
    },
    picks: {
      type: "array",
      description: "Top 1 to 3 best-matching bookable shows from the provided catalog",
      items: {
        type: "object",
        properties: {
          showId: {
            type: "string",
            description: "Exact showId from the provided catalog",
          },
          reason: {
            type: "string",
            description: "One crisp sentence explaining why this movie and showtime fit the user's constraints",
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

/**
 * Constraint-aware fallback matcher when GEMINI_API_KEY is not yet configured.
 */
function fallbackRecommend({ query, catalog }) {
  const q = query.toLowerCase();

  // Extract party size only when explicitly requested
  let partySize = null;
  const partyMatch =
    /\b([1-5])\s*(?:people|friends|tickets|seats|guests|of us|persons)\b/.exec(
      q
    ) || /\bfor\s+([1-5])\b/.exec(q);
  if (partyMatch) partySize = Number(partyMatch[1]);
  else if (/\b(solo|alone|just me|1 person)\b/.test(q)) partySize = 1;
  else if (/\b(date|couple|two of us)\b/.test(q)) partySize = 2;

  // Extract zone only when explicitly requested
  let zone = null;
  if (/\b(back|vip|rear|recliner)\b/.test(q)) zone = "back";
  else if (/\b(front|close|saver)\b/.test(q)) zone = "front";
  else if (/\b(center|centre|middle|standard)\b/.test(q)) zone = "center";

  // Extract budget (total)
  const budgetMatch =
    /\b(?:under|below|max|budget|less than)\s*[£$€]?\s*(\d+(?:\.\d+)?)\b/.exec(
      q
    ) || /[£$€]\s*(\d+(?:\.\d+)?)\b/.exec(q);
  const maxTotal = budgetMatch ? Number(budgetMatch[1]) : null;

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

  let targetTheaterId = null;
  if (/\b(london|leicester)\b/.test(q)) targetTheaterId = "leicester-square";
  else if (/\b(manchester|deansgate)\b/.test(q))
    targetTheaterId = "deansgate-manchester";
  else if (/\b(edinburgh|lothian)\b/.test(q))
    targetTheaterId = "lothian-edinburgh";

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
  const scored = catalog
    .filter((item) => item.availableCount >= effectiveCount)
    .map((item) => {
      let score = 0;
      const total = item.showPrice * effectiveCount;
      const dt = new Date(item.showDateTime);
      const hour = dt.getHours();
      const hay = `${item.title} ${item.genres.join(" ")} ${item.overview}`.toLowerCase();

      if (matchedGenres.length) {
        const hits = matchedGenres.filter((term) => hay.includes(term)).length;
        score += hits * 18;
      }

      // Direct word overlap with title/overview
      const words = q.split(/\W+/).filter((w) => w.length >= 4);
      for (const w of words) {
        if (hay.includes(w)) score += 5;
      }

      if (maxTotal != null) {
        score += total <= maxTotal ? 15 : -25;
      }
      if (maxRuntime != null && item.runtime) {
        score += item.runtime <= maxRuntime ? 12 : -20;
      }
      if (wantsTonight && item.dateKey === todayKey) score += 14;
      if (wantsTomorrow && item.dateKey === tmrwKey) score += 14;
      if (wantsEvening && hour >= 18) score += 10;
      if (wantsAfternoon && hour >= 12 && hour < 18) score += 10;
      if (wantsTopRated) score += (item.voteAverage || 0) * 3;
      if (wantsCheap) score += Math.max(0, 25 - item.showPrice);
      if (targetTheaterId) {
        score += item.theaterId === targetTheaterId ? 28 : -18;
      }

      score += (item.voteAverage || 0) * 1.2;

      return { item, score, total };
    })
    .sort((a, b) => b.score - a.score);

  const currencySymbol =
    env.STRIPE_CURRENCY === "gbp"
      ? "£"
      : env.STRIPE_CURRENCY === "eur"
      ? "€"
      : "$";

  // Deduplicate by movieId so user gets 3 distinct movie recommendations
  const pickedMovies = new Set();
  const top = [];
  for (const entry of scored) {
    if (pickedMovies.has(entry.item.movieId)) continue;
    pickedMovies.add(entry.item.movieId);
    const { item, total } = entry;
    const parts = [];
    if (item.genres.length) parts.push(item.genres.slice(0, 2).join(" / "));
    if (item.voteAverage) parts.push(`rated ${item.voteAverage.toFixed(1)}`);
    if (item.runtime) parts.push(`${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m`);
    parts.push(
      partySize
        ? `${currencySymbol}${total.toFixed(2)} total for ${partySize}`
        : `${currencySymbol}${item.showPrice.toFixed(2)} per seat`
    );
    top.push({
      showId: item.showId,
      reason: `${parts.join(", ")}. ${item.availableCount} open seats.`,
    });
    if (top.length >= 3) break;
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
  const ai = getClient();
  if (!ai) {
    return fallbackRecommend({ query, catalog });
  }

  // Prioritize matching cinema if mentioned, otherwise sample evenly across cinemas
  const qLower = query.toLowerCase();
  let hintedTheater = null;
  if (/\b(london|leicester)\b/.test(qLower)) hintedTheater = "leicester-square";
  else if (/\b(manchester|deansgate)\b/.test(qLower))
    hintedTheater = "deansgate-manchester";
  else if (/\b(edinburgh|lothian)\b/.test(qLower))
    hintedTheater = "lothian-edinburgh";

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
              "You are FilmDoor's movie booking assistant. Pick 1 to 3 best-matching bookable shows strictly from the provided JSON catalog based on the user's cinema or city preference, genre, runtime, date/time, budget, and party size. Never invent showIds. Prefer distinct movies. Do NOT assume 2 seats if the user did not mention a group size or number of people (return partySize: 0). Return zone: 'unspecified' if the user did not mention a seat position or tier. When partySize is 0, evaluate budgets per single ticket. Never use em-dashes or en-dashes. Keep reasons short, factual, and direct.",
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
    const validPicks = (parsed.picks || [])
      .filter((p) => p?.showId && validByShowId.has(p.showId))
      .slice(0, 3);

    if (!validPicks.length) {
      return fallbackRecommend({ query, catalog });
    }

    return {
      partySize: parsePartySize(parsed.partySize),
      zone: normalizeZone(parsed.zone),
      summary:
        parsed.summary ||
        `Here are the best matches for "${query}".`,
      picks: validPicks,
      poweredBy: usedModel,
    };
  } catch (err) {
    console.warn(`[gemini] Falling back to local matcher: ${err.message}`);
    return fallbackRecommend({ query, catalog });
  }
}
