import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleOriginalPracticeRequest } from "../cloudflare/original-practice-api.js";
import { normalizeOriginalPracticeBank } from "../shared/original-practice-content.js";
import { PHYSICS_MOCK_COMPONENTS } from "../shared/physics-0625-blueprint.js";

const copy = (value) => ({ en: value, zh: value });
const source = copy("Synthetic smoke-test fixture");
const explanation = copy("MOCK_GRADING_ONLY explanation");
const answer = copy("MOCK_GRADING_ONLY answer");
const criterion = copy("MOCK_GRADING_ONLY criterion");

function question(code, suffix) {
  return {
    id: `original-${code}-${suffix}`,
    approved: true,
    difficulty: "introductory",
    source,
    stem: copy(`Candidate stem ${suffix}`),
  };
}

function mockPaper(number, questionCount, type) {
  const questions = Array.from({ length: questionCount }, (_, index) => ({
    ...question("0625", `smoke-${number}-${index + 1}`),
    type,
    topic: "1.2",
    ...(type === "mcq" ? {
      marks: 1,
      options: ["First", "Second", "Third", "Fourth"],
      correctIndex: index % 4,
      explanation,
    } : {
      parts: [
        { id: "a", prompt: copy("Candidate calculation"), answer, criteria: Array(12).fill(criterion) },
        { id: "b", prompt: copy("Candidate graph"), answer, criteria: Array(8).fill(criterion), graph: true },
      ],
    }),
  }));
  return { id: `smoke-paper-${number}`, number, approved: true, source, questions };
}

const physicsBank = {
  schemaVersion: 1,
  code: "0625",
  version: "2026-2028-v1",
  topics: [],
  mockPapers: [
    mockPaper(6, 2, "structured"), mockPaper(5, 2, "structured"),
    mockPaper(4, 4, "structured"), mockPaper(3, 4, "structured"),
    mockPaper(2, 40, "mcq"), mockPaper(1, 40, "mcq"),
  ],
};
const paper = (bank, number) => bank.mockPapers.find((item) => item.number === number);
paper(physicsBank, 4).approved = false;
paper(physicsBank, 2).questions[39].approved = false;

const computingQuestion = {
  ...question("9618", "smoke-structured"),
  type: "structured",
  parts: [{ id: "a", prompt: copy("Candidate prompt"), answer: copy("Computing answer"), criteria: [copy("Computing criterion")] }],
};
const computingBank = {
  schemaVersion: 1,
  code: "9618",
  version: "2027-2029-v1",
  topics: [{ id: "smoke-topic", sectionCode: "1.2", title: copy("Computing topic"), questions: [computingQuestion] }],
};

const storage = new Map([
  ["editorial/original-practice/0625.json", physicsBank],
  ["editorial/original-practice/9618.json", computingBank],
]);
const authSecret = "fixture-physics-answers-auth-secret";

function authorization(id) {
  const payload = Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 60 })).toString("base64url");
  const signature = createHmac("sha256", authSecret).update(payload).digest("base64url");
  return { Authorization: `Bearer ${payload}.${signature}` };
}

async function request(path, options = {}, overrides = {}) {
  const response = await handleOriginalPracticeRequest(new Request(`https://expassway.test/api/original-practice/${path}`, options), {
    AUTH_SECRET: authSecret,
    DB: {
      prepare() {
        return { bind: (id) => ({ first: () => ({ id, role: id === "editor" ? "admin" : "student" }) }) };
      },
    },
    PRIVATE_IMPORTS_BUCKET: {
      get(key) {
        const bank = storage.get(key);
        if (!bank) return null;
        const json = JSON.stringify(bank);
        return { size: Buffer.byteLength(json), json: async () => JSON.parse(json) };
      },
    },
    ...overrides,
  });
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  return { status: response.status, ...(options.method === "HEAD" ? { body: await response.text() } : await response.json()),
    ...(response.headers.has("Retry-After") && { retryAfter: Number(response.headers.get("Retry-After")) }) };
}

function assertCandidatePayload(data) {
  assert.doesNotMatch(JSON.stringify(data), /MOCK_GRADING_ONLY|"(?:correctIndex|answer|criteria|rubric|explanation|marking)"\s*:/);
}

assert.deepEqual(Object.values(PHYSICS_MOCK_COMPONENTS).map(({ number, minutes, marks }) => [number, minutes, marks]), [
  [1, 45, 40], [2, 45, 40], [3, 75, 80], [4, 75, 80], [5, 75, 40], [6, 60, 40],
]);
assert.equal(normalizeOriginalPracticeBank(physicsBank, "0625").mockPapers.length, 6);

const multiSet = structuredClone(physicsBank);
const additionalPaper = mockPaper(1, 40, "mcq");
additionalPaper.set = 2;
additionalPaper.id += "-new";
additionalPaper.questions.forEach((item) => { item.id += "-new"; });
multiSet.mockPapers.push(additionalPaper);
storage.set("editorial/original-practice/0625.json", multiSet);
assert.equal((await request("0625/mocks/1")).data.set, 1);
const setTwo = await request("0625/mocks/1?set=2");
assert.equal(setTwo.data.set, 2);
assert.equal(setTwo.data.questions[0].id, additionalPaper.questions[0].id);
const setTwoAnswers = await request("0625/mocks/1/answers?set=2");
assert.equal(setTwoAnswers.status, 200);
assert.equal(setTwoAnswers.data.marking[0].id, additionalPaper.questions[0].id);
assert.equal((await request("0625/mocks/1/answers?set=3")).status, 404);
assert.equal((await request("0625/mocks/1?set=3")).status, 404);
assert.equal((await request("0625/mocks/1?set=4")).status, 404);
const duplicatePaper = structuredClone(multiSet);
duplicatePaper.mockPapers.at(-1).set = 1;
assert.throws(() => normalizeOriginalPracticeBank(duplicatePaper, "0625"), /mockPapers identities/);
storage.set("editorial/original-practice/0625.json", physicsBank);

const shortMcq = structuredClone(physicsBank);
paper(shortMcq, 1).questions.pop();
assert.throws(() => normalizeOriginalPracticeBank(shortMcq, "0625"), /mockPapers\[5\]\.marks/);
const shortTheory = structuredClone(physicsBank);
paper(shortTheory, 3).questions[0].parts[0].criteria.pop();
assert.throws(() => normalizeOriginalPracticeBank(shortTheory, "0625"), /mockPapers\[3\]\.marks/);

storage.set("editorial/original-practice/0625.json", shortMcq);
const invalidBank = await request("0625");
assert.equal(invalidBank.status, 503);
assert.equal(invalidBank.error.code, "ORIGINAL_PRACTICE_UNAVAILABLE");
assertCandidatePayload(invalidBank);
storage.set("editorial/original-practice/0625.json", physicsBank);

const listing = await request("0625");
assert.equal(listing.status, 200);
assert.deepEqual(listing.data.mockPapers.map(({ number, questionCount }) => [number, questionCount]), [[1, 40], [3, 4], [5, 2], [6, 2]]);
assertCandidatePayload(listing);
for (const number of [2, 4]) {
  const hiddenPaper = await request(`0625/mocks/${number}`);
  assert.equal(hiddenPaper.status, 404);
  assert.equal(hiddenPaper.error.code, "ORIGINAL_MOCK_NOT_FOUND");
  assert.equal((await request(`0625/mocks/${number}/submit`, { method: "POST" })).status, 404);
  assert.equal((await request(`0625/mocks/${number}/answers`)).status, 404);
}
assert.equal((await request("0625/mocks/4/answers?review=1")).status, 401);
assert.equal((await request("0625/mocks/4/answers?review=1", { headers: authorization("student") })).status, 403);
const draftAnswers = await request("0625/mocks/4/answers?review=1", { headers: authorization("editor") });
assert.equal(draftAnswers.status, 200);
assert.equal(draftAnswers.data.marking[0].id, paper(physicsBank, 4).questions[0].id);

const mcq = await request("0625/mocks/1");
assert.equal(mcq.status, 200);
assert.equal(mcq.data.questions.length, 40);
assert.deepEqual(mcq.data.questions[0].options, ["First", "Second", "Third", "Fourth"]);
assert.equal(mcq.data.questions[0].marks, 1);
assertCandidatePayload(mcq);

const theory = await request("0625/mocks/3");
assert.equal(theory.status, 200);
assert.equal(theory.data.questions[0].marks, 20);
assert.deepEqual(theory.data.questions[0].parts, [
  { id: "a", prompt: copy("Candidate calculation"), marks: 12 },
  { id: "b", prompt: copy("Candidate graph"), marks: 8, graph: true },
]);
assertCandidatePayload(theory);
assert.equal((await request("0625/mocks/1/submit")).status, 405);
assert.equal((await request("0625/mocks/1/answers", { method: "POST" })).status, 405);
assert.deepEqual(await request("0625/mocks/1/answers", { method: "HEAD" }), { status: 200, body: "" });
const mcqAnswers = await request("0625/mocks/1/answers");
assert.equal(mcqAnswers.status, 200);
assert.equal(mcqAnswers.data.marking.length, mcq.data.questions.length);
assert.deepEqual(mcqAnswers.data.marking[0], {
  id: mcq.data.questions[0].id, correctIndex: 0, explanation, topic: "1.2",
});

const choices = Array.from({ length: 40 }, (_, index) => index % 4);
for (const body of [undefined, "not JSON", JSON.stringify({ choices: choices.slice(0, -1) }),
  JSON.stringify({ choices: [4, ...choices.slice(1)] }), JSON.stringify({ choices: ["0", ...choices.slice(1)] })]) {
  const malformed = await request("0625/mocks/1/submit", { method: "POST", body });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.error.code, "INVALID_ANSWERS");
  assertCandidatePayload(malformed);
}

choices[0] = 1;
choices[1] = null;
const scored = await request("0625/mocks/1/submit", { method: "POST", body: JSON.stringify({ choices }) });
assert.equal(scored.status, 200);
assert.equal(scored.data.mode, "automatic");
assert.equal(scored.data.score, 38);
assert.equal(scored.data.marking.length, 40);
assert.deepEqual(scored.data.marking.slice(0, 3).map(({ correctIndex, earned }) => [correctIndex, earned]), [[0, 0], [1, 0], [2, 1]]);
assert.deepEqual(scored.data.marking[0].explanation, explanation);
assert.deepEqual(scored.data.marking.map(({ earned: _earned, ...item }) => item), mcqAnswers.data.marking);

const rubric = await request("0625/mocks/3/submit", { method: "POST" });
assert.equal(rubric.status, 200);
assert.equal(rubric.data.mode, "self-assessment");
assert.equal(rubric.data.score, null);
assert.equal(rubric.data.marking.length, theory.data.questions.length);
assert.deepEqual(rubric.data.marking[0], {
  id: theory.data.questions[0].id,
  parts: [{ id: "a", answer, criteria: Array(12).fill(criterion) }, { id: "b", answer, criteria: Array(8).fill(criterion) }],
});
const theoryAnswers = await request("0625/mocks/3/answers");
assert.equal(theoryAnswers.status, 200);
assert.deepEqual(theoryAnswers.data, { marking: rubric.data.marking });

const computing = await request("9618");
assert.equal(computing.status, 200);
assert.equal(computing.data.subject.code, "9618");
assert.equal(computing.data.available, true);
assert.deepEqual(computing.data.topics[0].questions, [computingQuestion]);
assert.equal(Object.hasOwn(computing.data, "mockPapers"), false);
const computingMock = await request("9618/mocks/1");
assert.equal(computingMock.status, 404);
assert.equal(computingMock.error.code, "ORIGINAL_SUBJECT_NOT_FOUND");

const learner = authorization("student");
const upstreamRequests = [];
let modelReply;
let reserved = false;
const aiEnv = {
  OPENAI_API_KEY: "mock-key", OPENAI_HINT_MODEL: "mock-model", OPENAI_API_BASE_URL: "https://www.rayinai.com",
  DB: {
    prepare(sql) {
      return { bind: (id) => ({
        first: () => sql.includes("ai_call_cooldowns") ? { called_at: Date.now() } : { id, role: "student" },
        run() {
          assert.match(sql, /INSERT INTO ai_call_cooldowns/);
          if (reserved) return { meta: { changes: 0 } };
          reserved = true;
          return { meta: { changes: 1 } };
        },
      }) };
    },
  },
};
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://www.rayinai.com/v1/responses");
    const modelRequest = JSON.parse(options.body);
    if (modelRequest.model === "gpt-5.6-luna") assert.equal(options.redirect, "error");
    assert.equal(modelRequest.store, false);
    assert.equal(modelRequest.stream, true);
    const context = JSON.parse(modelRequest.input[0].content[0].text);
    upstreamRequests.push(context);
    const completed = { type: "response.completed", response: { status: "completed", output_text: JSON.stringify(modelReply) } };
    return new Response(`data: ${JSON.stringify(completed)}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  };
  const ai = (path, body, headers = learner, overrides = aiEnv) => request(path, {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ language: "en", ...body }),
  }, overrides);
  const mcqQuestion = mcq.data.questions[0].id;
  const writtenQuestion = computingQuestion.id;
  assert.equal((await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 }, {})).status, 401);
  assert.equal((await ai("0625/ai/hint?review=1", { questionId: paper(physicsBank, 4).questions[0].id, mock: 4 }, authorization("editor"))).status, 404);
  assert.equal((await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 2 })).status, 404);
  assert.equal((await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1, set: 3 })).status, 404);
  assert.equal((await ai("0625/ai/hint", { questionId: mcqQuestion, set: 1 })).status, 400);
  const unconfiguredHint = await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 }, learner, { ...aiEnv, OPENAI_API_KEY: "" });
  assert.equal(unconfiguredHint.status, 200);
  assert.equal(unconfiguredHint.data.source, "study-guide");
  assert.equal((await ai("0625/ai/grade", { questionId: mcqQuestion, mock: 1, answers: [{ partId: "a", text: "A" }] })).status, 409);
  assert.equal((await ai("9618/ai/grade", { questionId: writtenQuestion, answers: [{ partId: "a", text: " " }] })).status, 400);
  assert.equal((await ai("9618/ai/grade", { questionId: writtenQuestion, answers: [{ partId: "a", text: "x".repeat(70000) }] })).status, 413);
  assert.equal((await ai("0625/ai/grade", { questionId: theory.data.questions[0].id, mock: 3, answers: [{ partId: "b", text: "Graph" }] })).status, 400);
  assert.equal(upstreamRequests.length, 0);
  assert.equal(reserved, false);

  modelReply = { hint: "Compare the properties named in the question." };
  const hint = await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 });
  assert.equal(hint.status, 200);
  assert.deepEqual(hint.data, modelReply);
  assert.deepEqual(upstreamRequests[0].options, ["First", "Second", "Third", "Fourth"]);
  assert.doesNotMatch(JSON.stringify(upstreamRequests[0]), /MOCK_GRADING_ONLY|correctIndex/);
  const cooldown = await ai("9618/ai/grade", { questionId: writtenQuestion, answers: [{ partId: "a", text: "Typed solution" }] });
  assert.equal(cooldown.status, 429);
  assert.equal(cooldown.error.code, "AI_GRADING_RATE_LIMITED");
  assert.equal(cooldown.retryAfter, 30);

  reserved = false;
  modelReply = { parts: [{ partId: "a", earnedMarks: 1, feedback: "Correct explanation." }], feedback: "Good." };
  const written = { questionId: writtenQuestion, answers: [{ partId: "a", text: "Typed solution" }] };
  const grade = await ai("9618/ai/grade", written);
  assert.equal(grade.status, 200);
  assert.equal(grade.data.maxMarks, 1);
  assert.equal(grade.data.earnedMarks, 1);
  assert.deepEqual(upstreamRequests.at(-1).grading[0].criteria, ["Computing criterion"]);
  assert.equal(upstreamRequests.at(-1).grading[0].studentAnswer, "Typed solution");
  reserved = false;
  modelReply.parts[0].earnedMarks = 3;
  assert.equal((await ai("9618/ai/grade", written)).status, 502);

  reserved = false;
  const beforeNative = upstreamRequests.length;
  const native = await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 }, learner, {
    ...aiEnv, OPENAI_API_KEY: "", BYOD_AI: {
      async run(model, payload) {
        assert.equal(model, "@cf/google/gemma-4-26b-a4b-it");
        assert.equal(payload.store, false);
        assert.doesNotMatch(payload.messages[1].content, /MOCK_GRADING_ONLY|correctIndex/);
        return { choices: [{ finish_reason: "stop", message: { content: "```json\n{\"hint\":\"Check which quantity the question asks you to compare.\"}\n```" } }] };
      },
    },
  });
  assert.equal(native.status, 200);
  assert.equal(upstreamRequests.length, beforeNative);

  reserved = false;
  modelReply = { hint: "Compare the quantities before choosing an answer." };
  const fallback = await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 }, learner, {
    ...aiEnv, BYOD_AI: { run: async () => ({ choices: [{ finish_reason: "length" }] }) },
  });
  assert.equal(fallback.status, 200);
  assert.equal(upstreamRequests.length, beforeNative + 1);
  reserved = false;
  modelReply = { hint: "The correct answer is A." };
  const invalidHint = await ai("0625/ai/hint", { questionId: mcqQuestion, mock: 1 });
  assert.equal(invalidHint.status, 200);
  assert.equal(invalidHint.data.source, "study-guide");
  assert.doesNotMatch(invalidHint.data.hint, /correct answer is A/i);

  reserved = false;
  modelReply = { parts: [{ partId: "a", earnedMarks: 1, feedback: "Correct explanation." }], feedback: "Good." };
  const lunaEnv = { ...aiEnv, AI_PROVIDER: "luna", BYOD_AI: { run: () => assert.fail("Explicit Luna uses only Rayin") } };
  const lunaGrade = await ai("9618/ai/grade", written, learner, lunaEnv);
  assert.equal(lunaGrade.status, 200);
  assert.equal(lunaGrade.data.earnedMarks, 1);
  reserved = false;
  assert.equal((await ai("9618/ai/grade", written, learner, { ...lunaEnv, OPENAI_API_BASE_URL: "https://www.rayinai.com@other.test" })).status, 503);
  assert.equal(reserved, false);
  globalThis.fetch = async (_url, { body }) => {
    assert.equal(JSON.parse(body).model, "gpt-5.6-luna");
    return new Response("upstream payload must stay private", { status: 404 });
  };
  const gated = await ai("9618/ai/grade", written, learner, lunaEnv);
  assert.equal(gated.status, 503);
  assert.doesNotMatch(JSON.stringify(gated.error), /upstream payload/);
} finally {
  globalThis.fetch = originalFetch;
}

console.log("Physics mock validation, answer keys, draft access, scoring and authenticated original AI provider checks passed.");
