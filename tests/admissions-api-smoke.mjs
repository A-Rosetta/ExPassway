import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Miniflare } from "miniflare";
import { handleAdmissionsRequest } from "../cloudflare/admissions-api.js";
import { reserveAiCallStatement } from "../cloudflare/ai-call-cooldown.js";

const authSecret = "admissions-smoke-test-only-auth-secret";
const destinationIds = ["us", "uk", "ca", "au", "sg", "hk", "nl", "de"];
const miniflare = new Miniflare({ modules: true, script: "export default { fetch: () => new Response() };", d1Databases: { DB: "admissions-test" } });
const actualFetch = globalThis.fetch;

function auth(user) {
  const iat = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: user, iat, exp: iat + 3600 })).toString("base64url");
  return `Bearer ${payload}.${createHmac("sha256", authSecret).update(payload).digest("base64url")}`;
}

try {
  const DB = await miniflare.getD1Database("DB");
  await DB.prepare("CREATE TABLE users (id TEXT PRIMARY KEY, disabled_at TEXT)").run();
  await DB.prepare("INSERT INTO users VALUES ('learner-a', NULL), ('learner-b', NULL), ('disabled-learner', '2026-11-01T00:00:00Z')").run();
  await DB.prepare("CREATE TABLE ai_call_cooldowns (user_id TEXT PRIMARY KEY REFERENCES users(id), reservation_id TEXT NOT NULL, called_at INTEGER NOT NULL)").run();
  const plan = {
    summary: "先核对计算机科学课程的先修科目。",
    actions: [
      { title: "本月核查要求", description: "阅读英国和新加坡的申请指南。" },
      { title: "安排考试", description: "核对语言证明要求并安排备考。" },
      { title: "整理活动", description: "记录夏季项目的目标和结果。" },
    ],
    checks: ["核对两地的本科申请日期。", "确认是否接受预估成绩。"],
  };
  let modelCalls = 0;
  let modelOutput = plan;
  let context;
  const env = { DB, AUTH_SECRET: authSecret, BYOD_AI: {
    async run(_model, sent) {
      modelCalls++;
      assert.equal(sent.store, false);
      assert.equal(sent.response_format.json_schema.strict, true);
      assert.equal(sent.response_format.json_schema.name, "admissions_plan");
      assert.match(sent.messages[0].content, /Simplified Chinese.*untrusted data/);
      const text = sent.messages[1].content;
      assert(!text.includes("learner-a"));
      assert(!text.includes("learner-b"));
      assert(!text.includes(authSecret));
      context = JSON.parse(text);
      return { response: modelOutput };
    },
  } };
  const request = (path, options = {}, overrides = {}) => handleAdmissionsRequest(new Request(`https://example.test/api/admissions/${path}`, options), { ...env, ...overrides });
  const guide = await request("destinations");
  assert.equal(guide.status, 200);
  assert.equal(guide.headers.get("Cache-Control"), "public, max-age=3600");
  const { destinations } = (await guide.json()).data;
  assert.deepEqual(destinations.map((destination) => destination.id), destinationIds);
  for (const { label, overview, steps, materials, sources } of destinations) {
    for (const text of [label, overview, ...steps.flatMap((step) => [step.title, step.description]), ...materials, ...sources.map((source) => source.label)]) {
      assert(text.en.length > 0);
      assert.match(text.zh, /\p{Script=Han}/u);
    }
    assert(steps.length >= 3 && materials.length >= 3 && sources.length >= 1);
    for (const { url } of sources) assert.equal(new URL(url).protocol, "https:");
  }
  assert.equal(await (await request("destinations", { method: "HEAD" })).text(), "");
  const headers = { Authorization: auth("learner-a"), "Content-Type": "application/json" };
  const intakeYear = new Date().getUTCFullYear() + 2;
  const payload = {
    destinationIds: ["uk", "sg"], stage: "as-level", intakeYear, submissionMonth: `${intakeYear - 1}-12`, language: "zh-CN", field: "计算机科学",
    profile: { currentGrade: "Year 12", academicResults: "Mathematics A", tests: "Preparing for language test", research: "Read an algorithms paper", winterActivities: "School club", summerActivities: "Build a prototype", competitions: "Math team", interests: "Applied mathematics", extracurricular: "Volunteer tutoring" },
  };
  const submit = (body, customHeaders = headers, overrides) => request("plan", { method: "POST", headers: customHeaders, body: typeof body === "string" ? body : JSON.stringify(body) }, overrides);
  assert.equal((await submit(payload, { "Content-Type": "application/json" })).status, 401);
  assert.equal((await submit(payload, { ...headers, Authorization: auth("disabled-learner") })).status, 403);
  assert.equal((await submit(payload, { ...headers, Origin: "https://other.test" })).status, 403);
  assert.equal((await submit(payload, { ...headers, "Content-Type": "text/plain" })).status, 415);
  assert.equal((await submit("[not JSON")).status, 400);
  assert.equal((await submit(" ".repeat(16385))).status, 413);
  assert.equal((await submit({ ...payload, destinationIds: ["uk", "uk"] })).status, 400);
  assert.equal((await submit({ ...payload, submissionMonth: `${intakeYear + 1}-12` })).status, 400);
  assert.equal((await submit({ ...payload, profile: { fullName: "Example" } })).status, 400);
  assert.equal((await submit({ ...payload, profile: { interest: "x" } })).status, 400);
  assert.equal((await submit({ ...payload, profile: { interests: "x".repeat(301) } })).status, 400);
  assert.equal((await submit({ ...payload, profile: { interests: "Email student@example.test" } })).status, 400);
  assert.equal((await submit(payload, headers, { BYOD_AI: undefined })).status, 503);
  assert.deepEqual((await DB.prepare("SELECT user_id FROM ai_call_cooldowns").all()).results, []);
  assert.equal(modelCalls, 0);

  const parallel = await Promise.all([submit(payload), submit(payload)]);
  assert.deepEqual(parallel.map((response) => response.status).sort(), [200, 429]);
  const success = parallel.find((response) => response.ok);
  assert.equal(success.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual((await success.json()).data.plan, plan);
  assert.match(parallel.find((response) => response.status === 429).headers.get("Retry-After"), /^[1-9]\d*$/);
  assert.equal(modelCalls, 1);
  assert.deepEqual(context.profile, payload.profile);
  assert.equal(context.submissionMonth, payload.submissionMonth);
  assert.deepEqual(context.destinations.map((destination) => destination.name), ["英国", "新加坡"]);

  await reserveAiCallStatement(DB, "learner-b", "prior-original-practice-request").run();
  const learnerB = { ...headers, Authorization: auth("learner-b") };
  assert.equal((await submit(payload, learnerB)).status, 429);
  assert.equal(modelCalls, 1);
  await DB.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'learner-b'").run();
  modelOutput = { ...plan, actions: [{ title: "One step", description: "Incomplete" }] };
  assert.equal((await submit(payload, learnerB)).status, 502);
  assert.equal(modelCalls, 2);

  await DB.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'learner-b'").run();
  const luna = { AI_PROVIDER: "luna", LUNA_API_KEY: "synthetic-rayin-key", OPENAI_API_KEY: "old-test-key", OPENAI_API_BASE_URL: "https://www.rayinai.com" };
  globalThis.fetch = async (url, { body, headers, redirect }) => {
    assert.equal(url, "https://www.rayinai.com/v1/responses");
    assert.equal(headers.Authorization, "Bearer synthetic-rayin-key");
    assert.equal(redirect, "error");
    const sent = JSON.parse(body);
    assert.equal(sent.model, "gpt-5.6-luna");
    assert.equal(sent.store, false);
    assert.equal(sent.stream, true);
    assert.equal(sent.text.format.name, "admissions_plan");
    assert.doesNotMatch(body, /learner-b|synthetic-rayin-key/);
    return Response.json({ status: "completed", output_text: JSON.stringify(plan) });
  };
  const lunaResult = await submit(payload, learnerB, luna);
  assert.equal(lunaResult.status, 200);
  assert.deepEqual((await lunaResult.json()).data.plan, plan);
  assert.equal(modelCalls, 2);
  console.log("Admissions official destination content, authentication, input validation, model payload privacy, output validation, and shared cooldown passed.");
} finally {
  globalThis.fetch = actualFetch;
  await miniflare.dispose();
}
