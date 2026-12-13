import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { unstable_splitSqlQuery } from "wrangler";
import { handleOriginalPracticeRequest } from "../cloudflare/original-practice-api.js";
import { handleLearningApiRequest } from "../cloudflare/learning-api.js";

const secret = "fixture-original-practice-attempt-secret";
const localized = (value) => ({ en: value, zh: value });
const source = localized("Synthetic paper for autosave testing");
const empty = { revision: 0, attempt: null, previous: null };
const reset = { startedAt: 0, finished: false, fields: {}, marks: {} };

function structured(prefix, index, markCount) {
  return {
    id: `original-0625-${prefix}-${index}`,
    type: "structured",
    approved: true,
    source,
    difficulty: "introductory",
    stem: localized(`Synthetic structured question ${prefix} ${index}`),
    parts: [{
      id: "a", graph: index === 0, prompt: localized("Synthetic prompt"),
      answer: localized("Fixture marking answer"),
      criteria: Array(markCount).fill(localized("Fixture marking criterion")),
    }],
  };
}

function choice(index) {
  return {
    id: `original-0625-mcq-${index}`,
    type: "mcq", approved: true, source, difficulty: "introductory", marks: 1,
    stem: localized(`Synthetic choice ${index}`), options: ["One", "Two", "Three", "Four"],
    correctIndex: 1, explanation: localized("Fixture marking explanation"), topic: "1.2",
  };
}

const topicPaper = {
  id: "practice-topic", sectionCode: "1.2", paperType: "practical", title: localized("Topic paper"),
  note: { approved: true, source, concept: localized("Concept"), example: localized("Example"), pitfall: localized("Pitfall") },
  questions: Array.from({ length: 5 }, (_, index) => structured("topic", index, 2)),
};
const draftTopic = {
  ...topicPaper, id: "draft-topic", sectionCode: "1.3",
  questions: Array.from({ length: 5 }, (_, index) => ({
    ...structured("draft-topic", index, 2), approved: index !== 0,
  })),
};
const legacyQuestion = structured("legacy", 1, 1);
const legacyTopic = {
  id: "legacy-topic", sectionCode: "1.4", title: localized("Individual Physics practice"),
  questions: [legacyQuestion],
};
const exam = { id: "choice-paper", number: 1, approved: true, source, questions: Array.from({ length: 40 }, (_, index) => choice(index)) };
const draftExam = {
  id: "draft-exam", number: 6, approved: false, source,
  questions: Array.from({ length: 2 }, (_, index) => ({ ...structured("draft-exam", index, 20), topic: "1.2" })),
};
const bank = { schemaVersion: 1, code: "0625", version: "2026-2028-v1",
  topics: [topicPaper, draftTopic, legacyTopic], mockPapers: [exam, draftExam] };
const computingQuestion = {
  ...structured("computing", 1, 2), id: "original-9618-computing-1",
};
const computingBank = { schemaVersion: 1, code: "9618", version: "2027-2029-v1",
  topics: [{
    id: "computing-topic", sectionCode: "1.2", title: localized("Computing topic"),
    questions: [computingQuestion, { ...computingQuestion, id: "original-9618-draft", approved: false }],
  }],
};

function token(id) {
  const body = Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 60 })).toString("base64url");
  return body + "." + createHmac("sha256", secret).update(body).digest("base64url");
}

const mf = new Miniflare({
  compatibilityDate: "2026-07-29", d1Databases: { DB: "original-practice-attempts" },
  modules: true, script: "export default { fetch() { return new Response('ok'); } };",
});
try {
  const DB = await mf.getD1Database("DB");
  for (const name of ["0001_initial.sql", "0031_original_practice_attempts.sql"]) {
    for (const statement of unstable_splitSqlQuery(await readFile(new URL(`../migrations/${name}`, import.meta.url), "utf8"))) {
      await DB.prepare(statement).run();
    }
  }
  await DB.prepare(`INSERT INTO users(id, display_name, role, disabled_at) VALUES
    ('alice', 'Alice', 'student', NULL), ('bob','Bob','student', NULL),
    ('editor','Editor','admin', NULL), ('disabled','Disabled','student','2026-01-01')`).run();
  let bankReads = 0;
  const env = {
    DB, AUTH_SECRET: secret,
    PRIVATE_IMPORTS_BUCKET: {
      async get(key) {
        bankReads += 1;
        const editorialBank = key === "editorial/original-practice/0625.json" ? bank
          : key === "editorial/original-practice/9618.json" ? computingBank : null;
        if (!editorialBank) return null;
        return { size: Buffer.byteLength(JSON.stringify(editorialBank)), json: async () => structuredClone(editorialBank) };
      },
    },
  };
  async function request({ path = topicPaper.id, code = "0625", user = "alice", method = "GET", data, body, headers = {} } = {}) {
    const init = { method, headers: { ...(user && { Authorization: `Bearer ${token(user)}` }), ...headers } };
    if (data !== undefined) init.body = JSON.stringify(data);
    if (body !== undefined) init.body = body;
    const response = await handleOriginalPracticeRequest(new Request(
      `https://expassway.test/api/original-practice/${code}/attempts/${path}`, init), env);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    return { status: response.status, ...(method === "HEAD" ? { body: await response.text() } : await response.json()) };
  }
  const put = (data, options = {}) => request({ method: "PUT", data, ...options });
  assert.equal((await request({ user: null })).status, 401);
  assert.equal((await put({ revision: 0, attempt: reset }, { user: null })).status, 401);
  assert.equal((await request({ user: "disabled" })).status, 403);
  assert.equal((await request({ user: "absent-user" })).status, 401);
  assert.equal(bankReads, 0);
  assert.equal((await request({ method: "POST" })).status, 405);
  assert.equal((await request({ path: "unknown" })).status, 404);
  assert.equal((await request({ path: "draft-topic?review=1", user: "editor" })).status, 404);
  assert.equal((await put({ revision: 0, attempt: reset }, { path: draftExam.id, user: "editor" })).status, 404);
  assert.deepEqual((await request()).data, empty);
  assert.deepEqual(await request({ method: "HEAD" }), { status: 200, body: "" });

  const key = `${topicPaper.questions[0].id}/a`;
  const graph = `${key}/graph`;
  const started = {
    startedAt: 1_800_000_000_000, finished: false,
    fields: { [key]: "我的原始作答", [graph]: [[[0, 0], [640, 360]]] }, marks: {},
  };
  const submitted = { ...started, finished: true, marks: { [`${key}/0`]: true, [`${key}/1`]: false } };
  const updated = { ...started, fields: { [key]: "Concurrent answer" } };
  const invalidBodies = [
    { revision: -1, attempt: started },
    { revision: 0, attempt: started, userId: "bob" },
    { revision: 0, attempt: { ...started, aiFeedback: "AI content" } },
    { revision: 0, attempt: { ...started, elapsedMs: 1200 } },
    { revision: 0, attempt: { ...started, fields: { "other-question": "answer" } } },
    { revision: 0, attempt: { ...started, fields: { [key]: "答".repeat(3001) } } },
    { revision: 0, attempt: { ...started, fields: { [graph]: [[[641, 0]]] } } },
    { revision: 0, attempt: { ...started, fields: { [graph]: [[]] } } },
    { revision: 0, attempt: { ...started, fields: { [graph]: [Array(501).fill([0, 0])] } } },
    { revision: 0, attempt: { ...started, marks: submitted.marks } },
    { revision: 0, attempt: { ...submitted, marks: { [`${key}/2`]: true } } },
    { revision: 0, attempt: { ...submitted, marks: { [`checked/${topicPaper.questions[0].id}`]: true } } },
    { revision: 0, attempt: { ...started, startedAt: 0 } },
    { revision: 0, attempt: reset, previous: started },
  ];
  for (const data of invalidBodies) {
    const bad = await put(data);
    assert.equal(bad.status, 400);
    assert.equal(bad.error.code, "INVALID_ORIGINAL_ATTEMPT");
  }
  assert.equal((await request({ method: "PUT", body: "{" })).status, 400);
  assert.equal((await request({ method: "PUT", body: "答".repeat(650_000) })).status, 413);
  assert.deepEqual((await request()).data, empty);

  const created = await Promise.all([put({ revision: 0, attempt: started }), put({ revision: 0, attempt: updated })]);
  assert.deepEqual(created.map(({ status }) => status).sort(), [200, 409]);
  const createdSnapshot = created.find(({ status }) => status === 200).data;
  assert.equal(createdSnapshot.revision, 1);
  assert.deepEqual(created.find(({ status }) => status === 409).error.details, createdSnapshot);
  assert.deepEqual((await request()).data, createdSnapshot);
  assert.deepEqual((await request({ user: "bob" })).data, empty);
  assert.deepEqual((await request({ path: exam.id })).data, empty);

  const submissions = await Promise.all([
    put({ revision: 1, attempt: submitted }),
    put({ revision: 1, attempt: { ...submitted, marks: {} } }),
  ]);
  assert.deepEqual(submissions.map(({ status }) => status).sort(), [200, 409]);
  const submittedSnapshot = submissions.find(({ status }) => status === 200).data;
  assert.equal(submittedSnapshot.revision, 2);
  const conflict = submissions.find(({ status }) => status === 409).error;
  assert.equal(conflict.code, "ORIGINAL_ATTEMPT_CONFLICT");
  assert.deepEqual(conflict.details, submittedSnapshot);
  assert.doesNotMatch(JSON.stringify(conflict.details), /Fixture marking|AI content/);

  const retake = await put({ revision: 2, attempt: reset, previous: submittedSnapshot.attempt });
  const resetSnapshot = { revision: 3, attempt: reset, previous: submittedSnapshot.attempt };
  assert.deepEqual(retake.data, resetSnapshot);
  assert.deepEqual((await request()).data, resetSnapshot);
  assert.deepEqual((await put({ revision: 2, attempt: started })).error.details, resetSnapshot);

  const choiceKey = exam.questions[0].id;
  const choices = { ...started, fields: { [choiceKey]: 0 } };
  assert.equal((await put({ revision: 0, attempt: { ...choices, fields: { [choiceKey]: "0" } } }, { path: exam.id })).status, 400);
  for (const elapsedMs of [-1, 1.2, 99_000_000, "1200"]) {
    assert.equal((await put({ revision: 0, attempt: { ...choices, elapsedMs } }, { path: exam.id })).status, 400);
  }
  assert.equal((await put({ revision: 0, attempt: { ...reset, elapsedMs: 0 } }, { path: exam.id })).status, 400);
  const timedChoice = { ...choices, elapsedMs: 23_000 };
  assert.deepEqual((await put({ revision: 0, attempt: timedChoice }, { path: exam.id })).data.attempt, timedChoice);

  const computingTopic = { code: "9618", path: "computing-topic" };
  const checked = {
    startedAt: submitted.startedAt, finished: true,
    fields: { [`${computingQuestion.id}/a`]: "An assessed individual answer" },
    marks: { [`checked/${computingQuestion.id}`]: true },
  };
  const draftCheck = { ...checked, marks: { "checked/original-9618-draft": true } };
  assert.equal((await put({ revision: 0, attempt: draftCheck }, computingTopic)).status, 400);
  assert.deepEqual((await put({ revision: 0, attempt: checked }, computingTopic)).data,
    { revision: 1, attempt: checked, previous: null });
  assert.deepEqual((await request(computingTopic)).data, { revision: 1, attempt: checked, previous: null });

  const legacyChecked = {
    ...checked, fields: { [`${legacyQuestion.id}/a`]: "Legacy assessment" },
    marks: { [`checked/${legacyQuestion.id}`]: true },
  };
  assert.deepEqual((await put({ revision: 0, attempt: legacyChecked }, { path: legacyTopic.id })).data,
    { revision: 1, attempt: legacyChecked, previous: null });

  const mixedRubric = { ...submitted, marks: { [`${key}/0`]: true, [`${key}/1`]: false } };
  assert.equal((await put({ revision: 3, attempt: started, previous: mixedRubric })).status, 200);
  assert.equal((await put({ revision: 1, attempt: { ...timedChoice, finished: true } }, { path: exam.id })).status, 200);
  await DB.batch([
    DB.prepare(`INSERT INTO exam_subjects (code, name, asset_key) VALUES ('0625', 'Physics', 'fixture-physics'), ('9618', 'Computer Science', 'fixture-cs')`),
    DB.prepare(`INSERT INTO original_practice_attempts (user_id, subject_code, paper_id, revision, snapshot)
      VALUES ('alice', '0625', ?, 1, ?)`).bind(draftTopic.id, JSON.stringify({ attempt: mixedRubric, previous: null })),
  ]);
  const scoped = async (type, user = "alice", code = "0625", owner = user) => {
    const response = await handleLearningApiRequest(new Request(`https://expassway.test/api/users/${owner}/${type}?subjectCode=${code}`, {
      headers: { Authorization: `Bearer ${token(user)}` },
    }), { ...env, CAMBRIDGE_PAPERS_HIDDEN: "true" });
    return { status: response.status, ...await response.json() };
  };
  const history = await scoped("practices");
  assert.equal(history.status, 200);
  assert.deepEqual(history.data.map((item) => item.paperId).sort(), [exam.id, topicPaper.id].sort());
  assert.deepEqual(history.data.find((item) => item.paperId === exam.id).result, { correct: 0, total: 1, accuracy: 0 });
  const rubric = history.data.find((item) => item.paperId === topicPaper.id);
  assert.equal(rubric.selfAssessed, true);
  assert.deepEqual(rubric.result, { correct: 1, total: 2, accuracy: 50 });
  const notebook = await scoped("notebook");
  assert.equal(notebook.status, 200);
  assert.equal(notebook.data.length, 2);
  assert.deepEqual(notebook.data.find((item) => item.paper === exam.id).assessment, { earned: 0, total: 1, selected: 0, answer: 1 });
  assert.deepEqual(notebook.data.find((item) => item.paper === topicPaper.id).assessment, { earned: 1, total: 2 });
  assert.doesNotMatch(JSON.stringify(notebook.data), /我的原始作答|Fixture marking|draft-topic/);
  assert.deepEqual((await scoped("notebook", "alice", "9618")).data, []);
  assert.equal((await scoped("notebook", "bob", "0625", "alice")).status, 403);

  assert.equal((await put({ revision: 0, attempt: updated }, { user: "bob" })).data.revision, 1);
  await DB.prepare("DELETE FROM users WHERE id = 'alice'").run();
  const rows = await DB.prepare("SELECT user_id FROM original_practice_attempts").all();
  assert.deepEqual(rows.results, [{ user_id: "bob" }]);

  console.log("Original paper autosave authentication, publication, validation, concurrent revisions, retakes, and account isolation passed.");
} finally {
  await mf.dispose();
}
