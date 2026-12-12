import { AuthError, requireCurrentUser } from "./auth-api.js";
import { SUBJECT_HUBS, subjectHubDefinition, usesSubjectHub } from "../shared/subject-catalogue.js";
import { cambridgeTransition, retiredCambridgeResponse } from "../shared/cambridge-transition.js";
import { applySubjectResourceRights, approvedExternalResourceUrl, mayShowAllRegionThresholds, mayShowChinaThresholds } from "./subject-resource-rights.js";

const JSON_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json; charset=utf-8",
};

const CORS_PREFLIGHT_HEADERS = {
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

const PAPER_SELECT = `
  SELECT
    p.*,
    s.name AS subject_name,
    s.name_zh AS subject_name_zh,
    s.asset_key,
    s.board,
    s.qualification
  FROM exam_papers p
  JOIN exam_subjects s ON s.code = p.subject_code
`;

function jsonResponse(status, payload, requestMethod = "GET") {
  const body = requestMethod === "HEAD" ? null : JSON.stringify(payload);
  return new Response(body, { status, headers: JSON_HEADERS });
}

function success(data, requestMethod) {
  return jsonResponse(200, { ok: true, data }, requestMethod);
}

function failure(status, code, message, requestMethod, details = null) {
  return jsonResponse(status, {
    ok: false,
    error: { code, message, details },
  }, requestMethod);
}

function routeNotFound(request, url) {
  return failure(
    404,
    "NOT_FOUND",
    `Route not found: ${request.method} ${url.pathname}${url.search}`,
    request.method
  );
}

function parseJson(value, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function apiTimestamp(value) {
  if (!value) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

export function subjectCapabilities(code, legacyAvailable = true) {
  const hub = subjectHubDefinition(code);
  const structured = hub?.structuredPractice === true;
  const sourceOnly = Boolean(hub && !structured);
  return {
    papers: legacyAvailable,
    structured: legacyAvailable && structured,
    components: Boolean(hub),
    resources: Boolean(hub),
    manualPaperBuilder: legacyAvailable && !sourceOnly && hub?.manualPaperBuilder !== false,
    smartPaperBuilder: legacyAvailable && !hub,
    equivalentPaperBuilder: legacyAvailable && !hub,
    onlinePractice: legacyAvailable && !sourceOnly,
    structuredAiGrading: legacyAvailable && structured,
    aiHints: legacyAvailable && !hub,
  };
}

function mapSubject(row, legacyAvailable = true) {
  return {
    code: row.code,
    board: row.board,
    qualification: row.qualification,
    name: row.name,
    nameZh: row.name_zh || "",
    assetKey: row.asset_key,
    active: Boolean(row.active),
    paperCount: legacyAvailable ? Number(row.paper_count || 0) : 0,
    questionCount: legacyAvailable ? Number(row.question_count || 0) : 0,
    capabilities: subjectCapabilities(row.code, legacyAvailable),
    createdAt: apiTimestamp(row.created_at),
    updatedAt: apiTimestamp(row.updated_at),
  };
}

function mapComponent(row) {
  return {
    id: `${row.subject_code}-${row.paper_number}`,
    subjectCode: row.subject_code,
    paperNumber: Number(row.paper_number),
    name: row.name,
    nameZh: row.name_zh || "",
    paperType: row.paper_type,
    questionType: row.question_type,
    durationMinutes: Number(row.duration_minutes),
    totalMarks: Number(row.total_marks),
    enabled: Boolean(row.enabled),
    capabilities: parseJson(row.capabilities, {}),
  };
}

function mapResource(row) {
  return {
    id: row.id,
    componentId: null,
    kind: row.kind,
    title: row.title,
    titleZh: row.title_zh || "",
    version: row.version || "",
    paperSlug: row.paper_slug || null,
    mimeType: row.content_type,
    status: row.status,
    metadata: parseJson(row.metadata, {}),
    examYearStart: row.exam_year_start == null ? null : Number(row.exam_year_start),
    examYearEnd: row.exam_year_end == null ? null : Number(row.exam_year_end),
    // Resource bytes are served through the authenticated content endpoint.
    downloadUrl: `/api/content/resources/${encodeURIComponent(row.id)}`,
  };
}

function mapPaper(row) {
  return {
    slug: row.slug,
    subjectCode: row.subject_code,
    subjectName: row.subject_name,
    subjectNameZh: row.subject_name_zh || "",
    assetKey: row.asset_key,
    board: row.board,
    qualification: row.qualification,
    year: Number(row.year),
    season: row.season,
    paperNumber: Number(row.paper_number),
    variant: Number(row.variant),
    paperType: row.paper_type,
    durationMinutes: Number(row.duration_minutes),
    sourceQuestionCount: Number(row.source_question_count),
    validQuestionCount: Number(row.valid_question_count),
    totalMarks: Number(row.total_marks ?? row.valid_question_count),
    discountedQuestions: parseJson(row.discounted_questions, []),
    qpFileName: row.qp_file_name,
    msFileName: row.ms_file_name,
    dataUrl: row.data_url || "",
    status: row.status,
    metadata: parseJson(row.metadata, {}),
    publishedAt: apiTimestamp(row.published_at),
    createdAt: apiTimestamp(row.created_at),
    updatedAt: apiTimestamp(row.updated_at),
  };
}

function licensedPaper(paper, transition) {
  if (transition.unrestricted) return paper;
  const qp = transition.paperGranted(paper.slug, "qp");
  const ms = transition.paperGranted(paper.slug, "ms");
  return {
    ...paper,
    qpFileName: qp ? paper.qpFileName : null,
    msFileName: ms ? paper.msFileName : null,
    dataUrl: transition.paperGranted(paper.slug, "questionData") ? paper.dataUrl : "",
    metadata: {
      ...(qp ? { qpStorageKey: paper.metadata?.qpStorageKey, sha256: paper.metadata?.sha256 } : {}),
      ...(ms ? { msStorageKey: paper.metadata?.msStorageKey, msSha256: paper.metadata?.msSha256 } : {}),
    },
  };
}

function mapQuestion(row) {
  const questionType = row.question_type || "mcq";
  return {
    id: row.id,
    board: row.board,
    subject: row.subject,
    subjectCode: row.subject_code || "",
    paper: row.paper,
    paperSlug: row.paper_slug || "",
    questionNo: row.question_no == null ? null : Number(row.question_no),
    difficulty: row.difficulty,
    topic: row.topic,
    year: row.year,
    stem: row.stem,
    options: parseJson(row.options, []),
    answer: questionType === "mcq" && row.answer != null ? Number(row.answer) : null,
    questionType,
    maxMarks: Number(row.max_marks || 1),
    content: parseJson(row.structured_content, {}),
    markScheme: parseJson(row.mark_scheme, {}),
    images: parseJson(row.images, []),
    skills: parseJson(row.skills, []),
    hints: parseJson(row.hints, []),
  };
}

function firstImageUrl(images) {
  const firstImage = Array.isArray(images) ? images[0] : null;
  return typeof firstImage === "string" ? firstImage : firstImage?.url || "";
}

async function listPublishedSubjects(db, transition) {
  const result = await db.prepare(`
    SELECT
      s.*,
      COUNT(DISTINCT p.slug) AS paper_count,
      COALESCE(SUM(p.valid_question_count), 0) AS question_count
    FROM exam_subjects s
    LEFT JOIN exam_papers p ON p.subject_code = s.code AND p.status = 'published'
    WHERE s.active = 1
    GROUP BY s.code
    ORDER BY s.qualification, s.name
  `).all();
  return result.results.map((row) => mapSubject(row, transition.open));
}

async function getSubjectOverview(env, subjectCode, transition) {
  const db = env.DB;
  const subject = await db.prepare(`
    SELECT s.*, COUNT(DISTINCT p.slug) AS paper_count,
      COALESCE(SUM(p.valid_question_count), 0) AS question_count
    FROM exam_subjects s
    LEFT JOIN exam_papers p ON p.subject_code = s.code AND p.status = 'published'
    WHERE s.code = ? AND s.active = 1
    GROUP BY s.code
    LIMIT 1
  `).bind(subjectCode).first();
  if (!subject) return null;
  const [components, resources, papers, questions] = await Promise.all([
    db.prepare(`SELECT * FROM exam_subject_components
      WHERE subject_code = ? AND enabled = 1 ORDER BY paper_number`).bind(subjectCode).all(),
    db.prepare(`SELECT * FROM subject_resources
      WHERE subject_code = ? AND status = 'published' ORDER BY created_at, id`).bind(subjectCode).all(),
    listPublishedPapers(db, subjectCode, transition),
    transition.scopeGranted("practice") ? db.prepare(`SELECT question.* FROM question_bank question
      JOIN exam_papers paper ON paper.slug = question.paper_slug
      WHERE question.subject_code = ? AND question.active = 1 AND paper.status = 'published'
        AND (question.subject_code <> '9618' OR (paper.paper_number BETWEEN 1 AND 3 AND question.question_type = 'structured'))
      ORDER BY paper.year, paper.season, paper.paper_number, paper.variant, question.question_no`)
      .bind(subjectCode).all() : { results: [] },
  ]);
  const mappedResources = resources.results.filter(transition.resourceGranted)
    .map((row) => applySubjectResourceRights(mapResource(row), env, subjectCode));
  const activeQuestions = questions.results.filter((row) => transition.paperGranted(row.paper_slug, "practice"));
  const syllabusResources = mappedResources.filter((item) => item.kind === "syllabus");
  const syllabus = syllabusResources.flatMap((item) => {
    const metadata = item.metadata;
    const directory = metadata.directory ?? metadata.sections ?? metadata.chapters;
    return Array.isArray(directory) ? directory : [];
  });
  const textbooks = mappedResources.filter((item) => item.kind === "textbook").map((item) => ({
    ...item,
    chapters: item.metadata.directory ?? item.metadata.chapters ?? item.metadata.sections ?? [],
    chapterMappings: item.metadata.chapterMappings || [],
  }));
  const counts = {
    syllabus: syllabusResources.length,
    textbooks: textbooks.length,
    papers: papers.length,
    questions: activeQuestions.length,
    components: components.results.length,
    resources: mappedResources.length,
  };
  return {
    subject: { ...mapSubject(subject, transition.open), paperCount: counts.papers, questionCount: counts.questions },
    components: components.results.map(mapComponent),
    resources: mappedResources,
    syllabusResources,
    syllabus,
    textbooks,
    papers,
    questions: activeQuestions.map(mapQuestion),
    counts,
    readiness: {
      syllabus: counts.syllabus > 0,
      textbooks: counts.textbooks > 0,
      papers: counts.papers > 0,
      questions: counts.questions > 0,
      manualPaperBuilder: subjectCapabilities(subjectCode).manualPaperBuilder && counts.questions > 0,
    },
  };
}

const THRESHOLD_SEASONS = new Map([
  ["May/June", "s"],
  ["February/March", "m"],
  ["October/November", "w"],
  ["s", "s"],
  ["m", "m"],
  ["w", "w"],
]);

const THRESHOLD_GRADES = ["A*", "A", "B", "C", "D", "E"];
const IGCSE_THRESHOLD_GRADES = [...THRESHOLD_GRADES, "F", "G"];
const DOUBLE_AWARD_THRESHOLD_GRADES = IGCSE_THRESHOLD_GRADES.map((grade) => grade.repeat(2));
const THRESHOLD_ROUTES = new Set(["AS", "linear", "staged"]);

function thresholdRows(rows, kind, gradeLabels, allRegions) {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object" || !Number.isFinite(Number(row.maxMarks))) return [];
    const components = Array.isArray(row.components)
      ? row.components.filter((component) => /^[A-Z0-9]{2,4}$/.test(String(component)))
      : [];
    const component = typeof row.component === "string" && /^[A-Z0-9]{2,4}$/.test(row.component)
      ? row.component
      : "";
    if (kind === "component" ? !component : components.length === 0) return [];
    const grades = Object.fromEntries(gradeLabels.map((grade) => {
      const value = row.grades?.[grade];
      const marks = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
      return [grade, Number.isFinite(marks) ? marks : null];
    }));
    return [{
      ...(kind === "component" ? { component } : {
        option: typeof row.option === "string" ? row.option : null,
        components,
        ...(allRegions && THRESHOLD_ROUTES.has(row.route) ? { route: row.route } : {}),
      }),
      maxMarks: Number(row.maxMarks),
      grades,
      markBasis: kind === "component" ? "raw" : "weighted",
    }];
  });
}

async function getGradeThresholds(env, subjectCode, year, season, allRegions) {
  const allowed = allRegions ? mayShowAllRegionThresholds : mayShowChinaThresholds;
  if (!allowed(subjectCode, year, season, env)) return { available: false, year, season };
  const result = await env.DB.prepare(`
    SELECT resource.metadata, subject.qualification
    FROM subject_resources resource
    JOIN exam_subjects subject ON subject.code = resource.subject_code
    WHERE resource.subject_code = ? AND resource.status = 'published'
      AND subject.active = 1
  `).bind(subjectCode).all();
  const targetSeason = THRESHOLD_SEASONS.get(season);
  const componentField = allRegions ? "componentThresholds" : "chinaComponentThresholds";
  const optionField = allRegions ? "optionThresholds" : "chinaOptionThresholds";
  const match = result.results
    .map((row) => ({ metadata: parseJson(row.metadata, {}), qualification: row.qualification }))
    .find(({ metadata }) => metadata?.resourceType === "grade_threshold"
      && Number(metadata.year) === year
      && metadata.season === targetSeason
      && (allRegions || (metadata.country === "China mainland" && Number(metadata.administrativeZone) === 5))
      && [metadata[componentField], metadata[optionField]].some((rows) => Array.isArray(rows) && rows.length));

  if (!match) return { available: false, year, season };
  const { metadata, qualification } = match;
  const gradeLabels = subjectCode === "0654" ? DOUBLE_AWARD_THRESHOLD_GRADES
    : qualification === "IGCSE" ? IGCSE_THRESHOLD_GRADES : THRESHOLD_GRADES;
  const componentThresholds = thresholdRows(metadata[componentField], "component", gradeLabels, allRegions);
  const optionThresholds = thresholdRows(metadata[optionField], "option", gradeLabels, allRegions);
  const sourceUrl = approvedExternalResourceUrl(metadata.sourceUrl || metadata.downloadUrl, env);
  const sourcePage = approvedExternalResourceUrl(metadata.sourcePage, env);
  if (!componentThresholds.length && !optionThresholds.length) {
    return { available: false, year, season };
  }
  return {
    available: true,
    year,
    season,
    publisher: typeof metadata.publisher === "string" ? metadata.publisher : "Cambridge International Education",
    sourceUrl,
    sourcePage,
    displayNote: noteText(allRegions ? metadata.allRegionsDisplayNote : metadata.displayNote),
    carryForwardNote: noteText(allRegions ? metadata.allRegionsCarryForwardNote : metadata.carryForwardNote),
    componentThresholds,
    optionThresholds,
  };
}

function noteText(note) {
  return typeof note === "string" ? note : "";
}

function capabilities(transition) {
  return {
    catalog: { papers: transition.open, structured: transition.scopeGranted("practice"), components: true, resources: true },
    subjects: Object.fromEntries(Object.keys(SUBJECT_HUBS).map((code) => [code, subjectCapabilities(code, transition.open)])),
  };
}

async function listPublishedPapers(db, subjectCode, transition) {
  if (!transition.open) return [];
  const result = await db.prepare(`
    ${PAPER_SELECT}
    WHERE p.subject_code = ? AND p.status = 'published' AND s.active = 1
    ORDER BY
      p.year,
      CASE p.season WHEN 'm' THEN 1 WHEN 's' THEN 2 WHEN 'w' THEN 3 ELSE 4 END,
      p.paper_number,
      p.variant
  `).bind(subjectCode).all();
  return result.results.filter((row) => transition.anyPaperGranted(row.slug))
    .map((row) => licensedPaper(mapPaper(row), transition));
}

async function getPublishedPaper(db, paperSlug) {
  const row = await db.prepare(`
    ${PAPER_SELECT}
    WHERE p.slug = ? AND p.status = 'published' AND s.active = 1
    LIMIT 1
  `).bind(paperSlug).first();
  return row ? mapPaper(row) : null;
}

async function listPaperQuestions(db, paperSlug) {
  const result = await db.prepare(`
    SELECT question.*
    FROM question_bank question JOIN exam_papers paper ON paper.slug = question.paper_slug
    WHERE question.active = 1 AND question.paper_slug = ?
      AND (question.subject_code <> '9618' OR (paper.paper_number BETWEEN 1 AND 3 AND question.question_type = 'structured'))
    ORDER BY question.question_no
  `).bind(paperSlug).all();
  return result.results.map(mapQuestion);
}

function legacyQuestionParts(questionKey) {
  const chemistrySet = questionKey.match(
    /^CIE-IGCHEM-SET-(0620_[sw]\d{2}_qp_\d{2})-(\d{1,2})$/i
  );
  if (chemistrySet) {
    return {
      source: "chemistry",
      paperSlug: chemistrySet[1].toLowerCase(),
      questionNo: Number(chemistrySet[2]),
    };
  }

  const coordinatedSet = questionKey.match(
    /^CIE-IGCOORD-SET-(0654_[msw]\d{2}_qp_\d{2})-(\d{1,2})$/i
  );
  if (coordinatedSet) {
    return {
      source: "coordinated-sciences",
      paperSlug: coordinatedSet[1].toLowerCase(),
      questionNo: Number(coordinatedSet[2]),
    };
  }

  const chemistryStandard = questionKey.match(
    /^CIE-IGCHEM-(\d{4})-([SW])-(\d{2})-(\d{1,2})$/i
  );
  if (!chemistryStandard) return null;
  return {
    source: "chemistry",
    paperSlug: `0620_${chemistryStandard[2].toLowerCase()}${chemistryStandard[1].slice(-2)}_qp_${chemistryStandard[3]}`,
    questionNo: Number(chemistryStandard[4]),
  };
}

async function getQuestionReference(db, questionKey) {
  let row = await db.prepare(`
    SELECT question.* FROM question_bank question
    JOIN exam_papers paper ON paper.slug = question.paper_slug
    JOIN exam_subjects subject ON subject.code = paper.subject_code
    WHERE question.id = ? AND question.active = 1
      AND paper.status = 'published' AND subject.active = 1 LIMIT 1
  `).bind(questionKey).first();
  let legacy = null;

  if (!row) {
    legacy = legacyQuestionParts(questionKey);
    if (!legacy || !Number.isInteger(legacy.questionNo) || legacy.questionNo < 1) return null;
    row = await db.prepare(`
      SELECT question.*
      FROM question_bank question
      JOIN exam_papers paper ON paper.slug = question.paper_slug
      JOIN exam_subjects subject ON subject.code = paper.subject_code
      WHERE question.paper_slug = ? AND question.question_no = ? AND question.active = 1
        AND paper.status = 'published' AND subject.active = 1
      LIMIT 1
    `).bind(legacy.paperSlug, legacy.questionNo).first();
  }

  if (!row?.paper_slug || row.question_no == null) return null;
  const images = parseJson(row.images, []);
  const reference = {
    id: legacy?.source === "coordinated-sciences" ? questionKey : row.id,
    questionKey,
    paperSlug: row.paper_slug,
    questionNo: Number(row.question_no),
    imageUrl: firstImageUrl(images),
    board: row.board,
    subject: row.subject,
    paper: row.paper,
  };
  if (images.length) reference.hasQuestionImage = true;
  if (!legacy) reference.subjectCode = row.subject_code || "";
  return reference;
}

async function getCurriculum(db, transition) {
  const subjects = await listPublishedSubjects(db, transition);
  const boards = {};
  for (const subject of subjects) {
    const board = subject.board || "CIE";
    boards[board] ||= {};
    boards[board][`${subject.qualification} ${subject.name}`] = !transition.unrestricted ? [] : usesSubjectHub(subject.code)
      ? subject.capabilities.structured ? ["Structured", "Practical"] : []
      : ["MCQ"];
  }
  return {
    grades: [...new Set(subjects.map((subject) => subject.qualification))],
    boards,
    subjectCodes: Object.fromEntries(subjects.map((subject) => [
      `${subject.qualification} ${subject.name}`,
      subject.code,
    ])),
  };
}

export async function handleReadApiRequest(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_PREFLIGHT_HEADERS });
  }
  const method = request.method === "HEAD" ? "GET" : request.method;

  if (method !== "GET") return routeNotFound(request, url);

  try {
    const transition = cambridgeTransition(env);
    if (url.pathname === "/api/catalog/subjects") {
      return success(await listPublishedSubjects(env.DB, transition), request.method);
    }

    const thresholdMatch = url.pathname.match(/^\/api\/catalog\/subjects\/([^/]+)\/(china|grade)-thresholds$/);
    if (thresholdMatch) {
      const subjectCode = decodeURIComponent(thresholdMatch[1]).trim();
      const yearValue = url.searchParams.get("year") || "";
      const season = url.searchParams.get("season") || "";
      if (!/^\d{4}$/.test(subjectCode) || !/^\d{4}$/.test(yearValue) || !THRESHOLD_SEASONS.has(season)) {
        return failure(400, "INVALID_INPUT", "Subject, year, or examination series is invalid.", request.method);
      }
      const year = Number(yearValue);
      if (year < 2000 || year > 2099) {
        return failure(400, "INVALID_INPUT", "Year must be between 2000 and 2099.", request.method);
      }
      return success(await getGradeThresholds(env, subjectCode, year, season, thresholdMatch[2] === "grade"), request.method);
    }

    const subjectOverviewMatch = url.pathname.match(/^\/api\/catalog\/subjects\/([^/]+)\/overview$/);
    if (subjectOverviewMatch) {
      await requireCurrentUser(request, env);
      const subjectCode = decodeURIComponent(subjectOverviewMatch[1]).trim();
      if (!/^\d{4}$/.test(subjectCode)) {
        return failure(400, "INVALID_INPUT", "Subject code must contain four digits.", request.method);
      }
      const overview = await getSubjectOverview(env, subjectCode, transition);
      if (!overview) return failure(404, "SUBJECT_NOT_FOUND", "Subject not found.", request.method);
      return success(overview, request.method);
    }

    const subjectPapersMatch = url.pathname.match(/^\/api\/catalog\/subjects\/([^/]+)\/papers$/);
    if (subjectPapersMatch) {
      const subjectCode = decodeURIComponent(subjectPapersMatch[1]).trim();
      if (!/^\d{4}$/.test(subjectCode)) {
        return failure(
          400,
          "INVALID_INPUT",
          "Subject code must contain four digits.",
          request.method
        );
      }
      return success(await listPublishedPapers(env.DB, subjectCode, transition), request.method);
    }

    const paperQuestionsMatch = url.pathname.match(/^\/api\/catalog\/papers\/([^/]+)\/questions$/);
    if (paperQuestionsMatch) {
      const paperSlug = decodeURIComponent(paperQuestionsMatch[1]).toLowerCase();
      if (!transition.paperGranted(paperSlug, "practice")) return retiredCambridgeResponse(request.method);
      const paper = await getPublishedPaper(env.DB, paperSlug);
      if (!paper) {
        return failure(404, "PAPER_NOT_FOUND", "Published paper not found.", request.method);
      }
      return success(await listPaperQuestions(env.DB, paperSlug), request.method);
    }

    const paperMatch = url.pathname.match(/^\/api\/catalog\/papers\/([^/]+)$/);
    if (paperMatch) {
      const paperSlug = decodeURIComponent(paperMatch[1]).toLowerCase();
      if (!transition.anyPaperGranted(paperSlug)) return retiredCambridgeResponse(request.method);
      const paper = await getPublishedPaper(env.DB, paperSlug);
      if (!paper) {
        return failure(404, "PAPER_NOT_FOUND", "Published paper not found.", request.method);
      }
      return success(licensedPaper(paper, transition), request.method);
    }

    const questionMatch = url.pathname.match(/^\/api\/questions\/([^/]+)$/);
    if (questionMatch) {
      if (!transition.scopeGranted("practice")) return retiredCambridgeResponse(request.method);
      const questionKey = decodeURIComponent(questionMatch[1]);
      const reference = await getQuestionReference(env.DB, questionKey);
      if (!reference) {
        return failure(404, "QUESTION_NOT_FOUND", "Question not found.", request.method);
      }
      if (!transition.paperGranted(reference.paperSlug, "practice")) return retiredCambridgeResponse(request.method);
      return success(reference, request.method);
    }

    if (url.pathname === "/api/meta/curriculum") {
      return success(await getCurriculum(env.DB, transition), request.method);
    }

    if (url.pathname === "/api/meta/storage") {
      return success({ mode: "d1" }, request.method);
    }

    if (url.pathname === "/api/meta/capabilities") {
      return success(capabilities(transition), request.method);
    }

    return routeNotFound(request, url);
  } catch (error) {
    if (error instanceof AuthError) {
      return failure(error.status, error.code, error.message, request.method, error.details);
    }
    console.error("D1 read API failed", error);
    return failure(
      500,
      "INTERNAL_SERVER_ERROR",
      "Unexpected server error.",
      request.method
    );
  }
}
