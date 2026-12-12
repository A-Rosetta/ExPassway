import { AuthError, failure, requireCurrentUser, success } from "./auth-api.js";
import {
  normalizeOriginalPracticeBank,
  ORIGINAL_PRACTICE_MAX_BYTES,
  originalPracticeSubjects,
} from "../shared/original-practice-content.js";

function uncached(response) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function loadTopics(bucket, code) {
  const object = await bucket?.get(`editorial/original-practice/${code}.json`);
  if (!object) return null;
  if (object.size > ORIGINAL_PRACTICE_MAX_BYTES) throw new Error("Editorial bank exceeds size limit.");
  return normalizeOriginalPracticeBank(await object.json(), code).topics;
}

function selectContent(subject, topics, review) {
  const selectedTopics = (topics ?? []).flatMap(({ note, questions, ...topic }) => {
    const selectedNote = review || note?.approved === true ? note : null;
    const selectedQuestions = review ? questions : questions.filter((question) => question.approved === true);
    return selectedNote || selectedQuestions.length
      ? [{ ...topic, note: selectedNote, questions: selectedQuestions }]
      : [];
  });
  const available = selectedTopics.length > 0;
  const status = review && topics === null ? "missingBank" : available ? "available" : "pending";
  return { subject, topics: selectedTopics, available, review, status };
}

export async function handleOriginalPracticeRequest(request, env) {
  const { method } = request;
  const url = new URL(request.url);
  const code = /^\/api\/original-practice\/(\d{4})\/?$/.exec(url.pathname)?.[1];
  const subject = originalPracticeSubjects[code];
  if (!subject) return uncached(failure(404, "ORIGINAL_SUBJECT_NOT_FOUND", "Subject not found.", method));
  if (method !== "GET" && method !== "HEAD") {
    return uncached(failure(405, "METHOD_NOT_ALLOWED", "Use GET to load original practice.", method));
  }
  const review = url.searchParams.get("review") === "1";
  try {
    if (review) {
      const { user } = await requireCurrentUser(request, env);
      if (user.role !== "admin") {
        throw new AuthError(403, "Editorial preview requires admin access.", "FORBIDDEN");
      }
    }
    const topics = await loadTopics(env.PRIVATE_IMPORTS_BUCKET, code);
    return uncached(success(selectContent(subject, topics, review), method));
  } catch (error) {
    if (error instanceof AuthError) {
      return uncached(failure(error.status, error.code, error.message, method));
    }
    return uncached(failure(503, "ORIGINAL_PRACTICE_UNAVAILABLE", "Original practice is temporarily unavailable.", method));
  }
}
