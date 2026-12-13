import { AuthError, failure, requireCurrentUser, success } from "./auth-api.js";
import { originalPracticeFeedback, readOriginalAiInput } from "./original-practice-ai.js";
import { handleOriginalPracticeAttempt } from "./original-practice-attempts.js";
import { gradeOriginalPaper, readOriginalPaperGradingInput } from "./original-practice-paper-grading.js";
import {
  normalizeOriginalPracticeBank,
  originalPracticeBankMaxBytes,
  originalPracticeSubjects,
} from "../shared/original-practice-content.js";
import { originalQuestionMarks } from "../shared/physics-0625-blueprint.js";
import { originalMockComponents } from "../shared/original-practice-blueprint.js";

function uncached(response) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function loadBank(bucket, code) {
  const object = await bucket?.get(`editorial/original-practice/${code}.json`);
  if (!object) return null;
  if (object.size > originalPracticeBankMaxBytes(code)) throw new Error("Editorial bank exceeds size limit.");
  return normalizeOriginalPracticeBank(await object.json(), code);
}

function publicMockPapers(bank, review) {
  return (bank?.mockPapers || []).filter((paper) => review || (paper.approved && paper.questions.every((question) => question.approved)))
    .sort((left, right) => left.set - right.set || left.number - right.number);
}

function mockSummary(paper, code) {
  return { ...originalMockComponents(code)[paper.number], set: paper.set, id: paper.id, questionCount: paper.questions.length,
    ...(paper.supervisor && { hasSupervisorGuide: true }) };
}

function candidateQuestion({ id, type, stem, options, parts, figure, table, topic, code }) {
  return {
    id, type, stem, marks: originalQuestionMarks({ type, marks: 1, parts }), topic,
    ...(options && { options }),
    ...(parts && { parts: parts.map(({ id, prompt, criteria, graph, language }) => ({
      id, prompt, marks: criteria.length, ...(graph && { graph }), ...(language && { language }),
    })) }),
    ...(figure && { figure }),
    ...(table && { table }),
    ...(code && { code }),
  };
}

async function submissionChoices(request, paper) {
  if (paper.questions[0].type !== "mcq") return [];
  const reader = request.body?.getReader();
  if (!reader) throw new AuthError(400, "Submit the answer sheet.", "INVALID_ANSWERS");
  const decoder = new TextDecoder();
  let input = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      input += decoder.decode(value, { stream: true });
      if (input.length > 1024) throw new Error("Answer sheet too large");
    }
    const { choices } = JSON.parse(input + decoder.decode());
    if (!Array.isArray(choices) || choices.length !== paper.questions.length
      || choices.some((choice) => choice !== null && (!Number.isInteger(choice) || choice < 0 || choice > 3))) throw new Error("Invalid answers");
    return choices;
  } catch {
    throw new AuthError(400, "Submit one valid choice or a blank for each question.", "INVALID_ANSWERS");
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function mockMarking(paper) {
  return paper.questions.map((question) => {
    if (question.type === "mcq") {
      const { id, correctIndex, explanation, topic } = question;
      return { id, correctIndex, explanation, topic };
    }
    return { id: question.id, parts: question.parts.map(({ id, answer, criteria }) => ({ id, answer, criteria })) };
  });
}

async function mockResult(request, paper) {
  const choices = await submissionChoices(request, paper);
  const answers = mockMarking(paper);
  const marking = choices.length ? answers.map((item, index) => ({
    ...item, earned: Number(item.correctIndex === choices[index]),
  })) : answers;
  return {
    mode: choices.length ? "automatic" : "self-assessment",
    score: choices.length ? marking.reduce((total, item) => total + item.earned, 0) : null,
    marking,
  };
}

function selectContent(subject, topics, review) {
  const selectedTopics = (topics ?? []).flatMap(({ note, questions, ...topic }) => {
    if (!review && topic.paperType && (!note?.approved || questions.some((question) => !question.approved))) return [];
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

export async function loadPublishedOriginalPapers(bucket, code) {
  const subject = originalPracticeSubjects[code];
  if (!subject) return [];
  const bank = await loadBank(bucket, code);
  return [...publicMockPapers(bank, false), ...selectContent(subject, bank?.topics ?? null, false).topics.filter(({ questions }) => questions.length)];
}

async function handleAiRequest(request, env, subject, action) {
  if (request.method !== "POST") {
    return uncached(failure(405, "METHOD_NOT_ALLOWED", "Unsupported practice request.", request.method));
  }
  const { user } = await requireCurrentUser(request, env);
  const input = await readOriginalAiInput(request, action);
  const bank = await loadBank(env.PRIVATE_IMPORTS_BUCKET, subject.code);
  const questions = input.mock === undefined
    ? selectContent(subject, bank?.topics ?? null, false).topics.flatMap((topic) => topic.questions)
    : publicMockPapers(bank, false).find((paper) => paper.number === input.mock && paper.set === (input.set ?? 1))?.questions || [];
  const question = questions.find((item) => item.id === input.questionId);
  if (!question) throw new AuthError(404, "Published practice question not found.", "ORIGINAL_QUESTION_NOT_FOUND");
  return uncached(success(await originalPracticeFeedback(request, env, user.id, action, question, input), request.method));
}

export async function handleOriginalPracticeRequest(request, env) {
  const { method } = request;
  const url = new URL(request.url);
  const match = /^\/api\/original-practice\/(\d{4})(?:\/mocks\/([1-6])(?:\/(submit|setup|answers))?|\/ai\/(hint|grade|grade-paper)|\/attempts\/([a-z0-9][a-z0-9-]{0,95}))?\/?$/.exec(url.pathname);
  const [, code, number, action, aiAction, attemptPaperId] = match || [];
  const set = url.searchParams.get("set") ?? "1";
  const subject = originalPracticeSubjects[code];
  if (!subject) return uncached(failure(404, "ORIGINAL_SUBJECT_NOT_FOUND", "Subject not found.", method));
  if (number && !Object.hasOwn(originalMockComponents(code), number)) {
    return uncached(failure(404, "ORIGINAL_MOCK_NOT_FOUND", "Mock paper not available.", method));
  }
  if (number && !/^[1-3]$/.test(set)) return uncached(failure(404, "ORIGINAL_MOCK_NOT_FOUND", "Mock paper not available.", method));
  const methods = attemptPaperId ? ["GET", "HEAD", "PUT"] : aiAction || action === "submit" ? ["POST"] : ["GET", "HEAD"];
  if (!methods.includes(method)) {
    return uncached(failure(405, "METHOD_NOT_ALLOWED", "Unsupported practice request.", method));
  }
  const review = url.searchParams.get("review") === "1";
  try {
    if (aiAction === "grade-paper") {
      const { user } = await requireCurrentUser(request, env);
      const input = await readOriginalPaperGradingInput(request);
      const paper = (await loadPublishedOriginalPapers(env.PRIVATE_IMPORTS_BUCKET, code)).find(({ id }) => id === input.paperId);
      if (!paper) throw new AuthError(404, "Published practice paper not found.", "ORIGINAL_PAPER_NOT_FOUND");
      return uncached(success(await gradeOriginalPaper(request, env, user.id, paper, input), method));
    }
    if (aiAction) return await handleAiRequest(request, env, subject, aiAction);
    if (attemptPaperId) {
      const { user } = await requireCurrentUser(request, env);
      const paper = (await loadPublishedOriginalPapers(env.PRIVATE_IMPORTS_BUCKET, code)).find(({ id }) => id === attemptPaperId);
      if (!paper) throw new AuthError(404, "Published practice paper not found.", "ORIGINAL_PAPER_NOT_FOUND");
      return uncached(await handleOriginalPracticeAttempt(request, env.DB, user.id, code, paper));
    }
    if (review) {
      const { user } = await requireCurrentUser(request, env);
      if (user.role !== "admin") {
        throw new AuthError(403, "Editorial preview requires admin access.", "FORBIDDEN");
      }
    }
    const bank = await loadBank(env.PRIVATE_IMPORTS_BUCKET, code);
    const papers = publicMockPapers(bank, review);
    if (number) {
      const paper = papers.find((candidate) => candidate.number === Number(number) && candidate.set === Number(set));
      if (!paper) return uncached(failure(404, "ORIGINAL_MOCK_NOT_FOUND", "Mock paper not available.", method));
      if (action === "submit") return uncached(success(await mockResult(request, paper), method));
      if (action === "answers") return uncached(success({ marking: mockMarking(paper) }, method));
      if (action === "setup") {
        return uncached(paper.supervisor ? success({ supervisor: paper.supervisor }, method)
          : failure(404, "ORIGINAL_MOCK_SETUP_NOT_FOUND", "Teacher setup is unavailable.", method));
      }
      return uncached(success({ ...mockSummary(paper, code), instructions: paper.instructions,
        questions: paper.questions.map(candidateQuestion) }, method));
    }
    return uncached(success({ ...selectContent(subject, bank?.topics ?? null, review),
      ...(papers.length > 0 && { mockPapers: papers.map((paper) => mockSummary(paper, code)) }) }, method));
  } catch (error) {
    if (error instanceof AuthError) {
      const response = uncached(failure(error.status, error.code, error.message, method, error.details));
      if (error.status === 429 && error.details?.retryAfterSeconds) {
        response.headers.set("Retry-After", String(error.details.retryAfterSeconds));
      }
      return response;
    }
    return uncached(failure(503, "ORIGINAL_PRACTICE_UNAVAILABLE", "Original practice is temporarily unavailable.", method));
  }
}
