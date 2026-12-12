export const CAMBRIDGE_RETIREMENT_AT = "2027-02-28T04:00:00.000Z";

const retirementTime = Date.parse(CAMBRIDGE_RETIREMENT_AT);
const paperSlugPattern = /^\d{4}_[msw]\d{2}_qp_[1-5][1-9]\d?$/;
const paperSlugInPath = /(?:^|\/)(\d{4}_[msw]\d{2}_qp_[1-5][1-9]\d?)(?:[/.]|$)/;
const staticPrefixes = ["/assets/exam-question-images", "/assets/question-images"];
const supportedPaperUses = ["qp", "ms", "questionImages", "markSchemeImages", "questionData", "practice", "export"];
const paperResourceKinds = new Set(["qp", "ms", "insert", "source"]);

function scopedExpiry(value, fallback) {
  if (value === true) return fallback;
  if (typeof value !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return 0;
  const time = Date.parse(value);
  return Number.isFinite(time) ? Math.min(time, fallback) : 0;
}

export function legacyStaticPath(pathname) {
  return staticPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function cambridgeTransition(env = {}, now = Date.now()) {
  const configured = env.CAMBRIDGE_RETIREMENT_AT;
  const deadline = configured == null ? retirementTime : scopedExpiry(configured, retirementTime);
  const manifest = env.CAMBRIDGE_TRANSITION_ALLOWLIST;
  let grants = null;
  if (manifest !== undefined && manifest !== null) {
    try {
      const parsed = JSON.parse(manifest);
      grants = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_error) {
      grants = {};
    }
  }
  const open = env.CAMBRIDGE_PAPERS_HIDDEN !== "true" && now < deadline;
  const paperGranted = (slug, use) => open && (grants === null || (paperSlugPattern.test(slug)
    && scopedExpiry(grants.papers?.[slug]?.[use], deadline) > now));
  const anyPaperGranted = (slug) => supportedPaperUses.some((use) => paperGranted(slug, use));
  const scopeGranted = (use) => open && (grants === null
    || Object.keys(grants.papers || {}).some((slug) => paperGranted(slug, use)));

  return {
    open,
    unrestricted: open && grants === null,
    retirementAt: new Date(deadline).toISOString(),
    paperGranted,
    anyPaperGranted,
    scopeGranted,
    staticGranted: (path) => open && (grants === null || scopedExpiry(grants.static?.[path], deadline) > now),
    resourceGranted: (row) => {
      const slug = row.paper_slug ?? row.paperSlug;
      let metadata = row.metadata;
      if (typeof metadata === "string") {
        try { metadata = JSON.parse(metadata); } catch (_error) { metadata = null; }
      }
      const source = [row.id, row.storage_key, metadata?.resourceType, metadata?.fileName].filter(Boolean).join("/");
      const examDocument = /(?:examiner[-_ /](?:reports?|comments?)|(?:^|[-_/])(?:qp|ms|er)(?:[-_/.]|$))/i.test(source)
        || /(?:past[-_ ]papers?|mark[-_ ]schemes?|question[-_ ]papers?|source[-_ ]inserts?)/i.test(metadata?.resourceType || "");
      if (!slug && !paperResourceKinds.has(row.kind) && !examDocument) return true;
      return open && (grants === null || scopedExpiry(grants.resources?.[row.id], deadline) > now);
    },
  };
}

export function legacyAssetRequest(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname).replaceAll("\\", "/").replace(/\/{2,}/g, "/");
  } catch (_error) {
    return null;
  }
  // URL parsing normalizes encoded dot segments before Assets sees them. Apply
  // the same normalization after decoding encoded separators in request paths.
  path = new URL(`https://assets.invalid${path}`).pathname.toLowerCase();
  if (legacyStaticPath(path)) return { staticPath: path };
  const download = path.match(/^\/api\/catalog\/papers\/([^/]+)\/download\/(qp|ms)$/);
  if (download) return { paperSlug: download[1], use: download[2] };
  if (path.startsWith("/api/content/question-images/")) {
    return {
      paperSlug: path.match(paperSlugInPath)?.[1] || "",
      use: /(?:\/ms-q\d+|-ms-)\b/.test(path) ? "markSchemeImages" : "questionImages",
    };
  }
  if (path.startsWith("/api/content/question-data/")) {
    return { paperSlug: path.match(paperSlugInPath)?.[1] || "", use: "questionData" };
  }
  return null;
}

export function retiredCambridgeResponse(method = "GET") {
  return new Response(method === "HEAD" ? null : JSON.stringify({
    ok: false,
    error: { code: "CAMBRIDGE_PAPER_RETIRED", message: "This Cambridge past-paper resource is no longer available." },
  }), {
    status: 410,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

export function retiredPracticeResult(result) {
  if (!result || typeof result !== "object") return null;
  return {
    total: Number(result.total || 0),
    correct: Number(result.correct || 0),
    wrong: Number(result.wrong || 0),
    accuracy: Number(result.accuracy || 0),
    unanswered: Number(result.unanswered ?? (Array.isArray(result.details)
      ? result.details.filter((detail) => detail?.selectedIndex === -1).length : 0)),
    submittedAt: result.submittedAt || null,
    elapsedSeconds: Number(result.elapsedSeconds || 0),
    hintUsedQuestions: Number(result.hintUsedQuestions || 0),
    totalHintClicks: Number(result.totalHintClicks || 0),
    details: [],
    sourceRetired: true,
  };
}

export function retiredWrongLog(log) {
  if (!Array.isArray(log)) return null;
  return log.map((row) => ({
    topic: String(row?.topic || "Unclassified"),
    mistake: String(row?.mistake || "unknown"),
    correct: Number(row?.correct || 0),
    wrong: Number(row?.wrong || 0),
  }));
}
