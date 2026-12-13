import { AuthError, success } from "./auth-api.js";
import { originalMockComponents } from "../shared/original-practice-blueprint.js";

// Leave space for the row keys and revision within D1's 2,000,000-byte row limit.
const MAX_BODY_BYTES = 1_900_000;
const MAX_ANSWER_LENGTH = 3000;
const encoder = new TextEncoder();

function invalidAttempt() {
  return new AuthError(400, "Submit a valid snapshot of this paper's answers.", "INVALID_ORIGINAL_ATTEMPT");
}

function attemptTooLarge() {
  return new AuthError(413, "The saved paper exceeds the size limit.", "ORIGINAL_ATTEMPT_TOO_LARGE");
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readAttemptBody(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) throw attemptTooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw invalidAttempt();

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let input = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw attemptTooLarge();
      input += decoder.decode(value, { stream: true });
    }
    return JSON.parse(input + decoder.decode());
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw invalidAttempt();
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function validGraph(strokes) {
  return Array.isArray(strokes) && strokes.length <= 100 && strokes.every((stroke) =>
    Array.isArray(stroke) && stroke.length > 0 && stroke.length <= 500 && stroke.every((point) =>
      Array.isArray(point) && point.length === 2 && point.every(Number.isInteger)
      && point[0] >= 0 && point[0] <= 640 && point[1] >= 0 && point[1] <= 360));
}

function paperFields(questions, isIndividualPractice) {
  const fields = new Map();
  const marks = new Set();
  for (const question of questions) {
    if (isIndividualPractice) marks.add(`checked/${question.id}`);
    if (question.type === "mcq") {
      fields.set(question.id, (value) => Number.isInteger(value) && value >= 0 && value < question.options.length);
      continue;
    }
    for (const part of question.parts) {
      const key = `${question.id}/${part.id}`;
      fields.set(key, (value) => typeof value === "string" && value.length <= MAX_ANSWER_LENGTH);
      if (part.graph) fields.set(`${key}/graph`, validGraph);
      part.criteria.forEach((_, index) => marks.add(`${key}/${index}`));
    }
  }
  return { fields, marks };
}

function validSnapshot(attempt, allowed, durationMs, allowDraftMarks = false) {
  if (!isRecord(attempt) || Object.keys(attempt).some((key) => !["startedAt", "finished", "fields", "marks", "elapsedMs"].includes(key))) return false;
  const { startedAt, finished, fields, marks, elapsedMs } = attempt;
  if (!Number.isSafeInteger(startedAt) || startedAt < 0 || startedAt > 8_640_000_000_000_000
    || typeof finished !== "boolean" || !isRecord(fields) || !isRecord(marks)) return false;
  if (elapsedMs !== undefined && (!startedAt || !durationMs || !Number.isSafeInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > durationMs)) return false;
  const answerFields = Object.entries(fields);
  const markFields = Object.entries(marks);
  if (startedAt === 0 && (finished || answerFields.length || markFields.length)) return false;
  if (!finished && markFields.length && !allowDraftMarks) return false;
  return answerFields.every(([key, value]) => allowed.fields.get(key)?.(value))
    && markFields.every(([key, value]) => allowed.marks.has(key) && typeof value === "boolean");
}

async function readAttemptSnapshot(db, userId, subjectCode, paperId) {
  const row = await db.prepare(`
    SELECT revision, snapshot FROM original_practice_attempts
    WHERE user_id = ? AND subject_code = ? AND paper_id = ?`)
    .bind(userId, subjectCode, paperId).first();
  return row
    ? { revision: row.revision, ...JSON.parse(row.snapshot) }
    : { revision: 0, attempt: null, previous: null };
}

export async function handleOriginalPracticeAttempt(request, db, userId, subjectCode, paper) {
  if (request.method !== "PUT") {
    return success(await readAttemptSnapshot(db, userId, subjectCode, paper.id), request.method);
  }

  const body = await readAttemptBody(request);
  if (!isRecord(body) || Object.keys(body).some((key) => !["revision", "attempt", "previous"].includes(key))) {
    throw invalidAttempt();
  }
  const { revision, attempt, previous = null } = body;
  const computingTopic = subjectCode === "9618" && Boolean(paper.paperType);
  const allowed = paperFields(paper.questions, Boolean(paper.sectionCode && !paper.paperType));
  const allowedPrevious = computingTopic ? paperFields(paper.questions, true) : allowed;
  const durationMs = originalMockComponents(subjectCode)[paper.number]?.minutes * 60_000;
  if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER
    || !validSnapshot(attempt, allowed, durationMs, computingTopic)
    || (previous !== null && (!validSnapshot(previous, allowedPrevious, durationMs) || !previous.finished))) throw invalidAttempt();

  const snapshot = JSON.stringify({ attempt, previous });
  if (encoder.encode(snapshot).byteLength > MAX_BODY_BYTES) throw attemptTooLarge();
  const row = revision === 0
    ? await db.prepare(`
        INSERT INTO original_practice_attempts (user_id, subject_code, paper_id, revision, snapshot)
        VALUES (?, ?, ?, 1, ?)
        ON CONFLICT (user_id, subject_code, paper_id) DO NOTHING
        RETURNING revision`)
      .bind(userId, subjectCode, paper.id, snapshot).first()
    : await db.prepare(`
        UPDATE original_practice_attempts
        SET revision = revision + 1, snapshot = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE user_id = ? AND subject_code = ? AND paper_id = ? AND revision = ?
        RETURNING revision`)
      .bind(snapshot, userId, subjectCode, paper.id, revision).first();
  if (!row) {
    const latest = await readAttemptSnapshot(db, userId, subjectCode, paper.id);
    throw new AuthError(409, "A newer saved snapshot exists for this paper.", "ORIGINAL_ATTEMPT_CONFLICT", latest);
  }
  return success({ revision: row.revision, attempt, previous }, request.method);
}
