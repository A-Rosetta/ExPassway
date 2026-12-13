import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Miniflare } from "miniflare";
import { handleByodRequest } from "../cloudflare/byod-api.js";

const AUTH_SECRET = "byod-test-only-auth-secret-not-used-outside-tests";
const PROVIDER = "https://approved.test/v1/responses";
const jpeg = Buffer.from("/9j/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAAYABgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAAAAAAAA//9k=", "base64");
const mf = new Miniflare({ modules: true, script: "export default { fetch: () => new Response() };", d1Databases: { DB: "byod-test" } });
const actualFetch = globalThis.fetch;

function token(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: user, iat: now, exp: now + 3600 })).toString("base64url");
  return `Bearer ${payload}.${createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url")}`;
}

try {
  const db = await mf.getD1Database("DB");
  await db.prepare("CREATE TABLE users (id TEXT PRIMARY KEY, disabled_at TEXT)").run();
  await db.prepare("INSERT INTO users(id) VALUES ('learner'), ('another'), ('invited-other')").run();
  await db.prepare("INSERT INTO users VALUES ('disabled-learner', '2026-11-01T00:00:00Z')").run();
  await db.prepare(`CREATE TABLE ai_call_cooldowns (
    user_id TEXT PRIMARY KEY REFERENCES users(id), reservation_id TEXT NOT NULL, called_at INTEGER NOT NULL
  )`).run();
  const options = {
    DB: db, AUTH_SECRET, BYOD_ENABLED: "true", BYOD_PROCESSOR_APPROVED: "true", BYOD_INVITED_USER_IDS: "learner, invited-other",
    BYOD_API_KEY: "byod-test-key", BYOD_MODEL: "byod-test-model", BYOD_RESPONSES_URL: PROVIDER,
  };
  const call = (path, headers, overrides = {}, body = null) => handleByodRequest(new Request(`https://www.example.test/api/byod/${path}`, {
    headers, method: body === null ? "GET" : "POST", body, ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
  }), { ...options, ...overrides });
  const auth = { Authorization: token("learner") };
  const upload = { ...auth, "X-BYOD-Rights": "own-work", "Content-Type": "image/jpeg" };
  const denied = { previewAvailable: false, available: false };
  const localOnly = { previewAvailable: true, available: false };
  const status = async (headers, overrides) => (await (await call("status", headers, overrides)).json()).data;
  assert.deepEqual(await status({}), denied);
  assert.deepEqual(await status({ Authorization: "Bearer invalid" }), denied);
  assert.deepEqual(await status({ Authorization: token("disabled-learner") }), denied);
  assert.deepEqual(await status({ ...auth, Origin: "https://other.test" }), denied);
  assert.deepEqual(await status(auth, { BYOD_ENABLED: "false" }), localOnly);
  assert.deepEqual(await status(auth, { BYOD_PROCESSOR_APPROVED: "false" }), localOnly);
  assert.deepEqual(await status(auth, { BYOD_RESPONSES_URL: "https://www.rayinai.com/v1/responses" }), localOnly);
  assert.deepEqual(await status(auth, { OPENAI_API_KEY: "byod-test-key" }), localOnly);
  assert.deepEqual(await status(auth, { BYOD_INVITED_USER_IDS: "" }), localOnly);
  assert.deepEqual(await status({ Authorization: token("another") }), localOnly);
  assert.deepEqual(await status(auth), { previewAvailable: true, available: true });
  assert.equal((await call("assist", upload, { BYOD_ENABLED: "false" }, jpeg)).status, 503);
  assert.equal((await call("assist", { ...upload, Authorization: token("another") }, {}, jpeg)).status, 403);
  assert.equal((await call("assist", { ...upload, Authorization: "Bearer invalid" }, {}, jpeg)).status, 401);
  assert.equal((await call("assist", { ...upload, Origin: "https://other.test" }, {}, jpeg)).status, 403);
  assert.equal((await call("assist", { ...upload, "X-BYOD-Rights": "unknown" }, {}, jpeg)).status, 400);
  assert.equal((await call("assist", { ...upload, "Content-Type": "application/pdf" }, {}, jpeg)).status, 415);
  assert.equal((await call("assist", upload, {}, new Uint8Array([255, 216, 255, 217]))).status, 422);
  assert.equal((await call("assist", { ...upload, "Content-Length": "4000000" }, {}, jpeg)).status, 413);
  assert.equal((await call("assist", upload, {}, new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(3 * 1024 * 1024 + 1)); controller.close(); },
  }))).status, 413);
  assert.deepEqual((await db.prepare("SELECT * FROM ai_call_cooldowns").all()).results, []);

  const marker = Buffer.from("private jpeg annotation");
  const withMarker = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([255, 254, 0, marker.length + 2]), marker, jpeg.subarray(2)]);
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    if (url !== PROVIDER) return actualFetch(url, init);
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer byod-test-key");
    const sent = JSON.parse(init.body);
    assert.equal(sent.store, false);
    assert.equal(sent.model, "byod-test-model");
    assert.equal(sent.input.length, 1);
    assert.equal(sent.input[0].content[1].image_url, `data:image/jpeg;base64,${jpeg.toString("base64")}`);
    assert(!init.body.includes("learner"), "The provider receives no account ID.");
    assert.equal(sent.text.format.strict, true);
    calls += 1;
    if (calls === 1) return Response.json({ output_text: JSON.stringify({ kind: "answer", hint: "Count the squares.", steps: ["Count both rows."], answer: "Six.", message: "" }) });
    return Response.json({ output_text: JSON.stringify({ kind: "unclear", hint: "", steps: [], answer: "", message: "Show the entire question." }) });
  };
  const [first, second] = await Promise.all([call("assist", upload, {}, withMarker), call("assist", upload, {}, withMarker)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 429]);
  const ok = first.ok ? first : second;
  const limited = first.ok ? second : first;
  assert.match(limited.headers.get("Retry-After"), /^\d+$/);
  assert.equal(ok.headers.get("Cache-Control"), "private, no-store");
  assert.equal(ok.headers.has("Access-Control-Allow-Origin"), false);
  assert.deepEqual((await ok.json()).data, { kind: "answer", hint: "Count the squares.", steps: ["Count both rows."], answer: "Six." });
  const other = await call("assist", { ...upload, Authorization: token("invited-other"), "X-BYOD-Rights": "ai-permission" }, {}, jpeg);
  assert.deepEqual((await other.json()).data, { kind: "unclear", message: "Show the entire question." });
  assert.equal(calls, 2);
  assert.deepEqual((await db.prepare("SELECT user_id FROM ai_call_cooldowns ORDER BY user_id").all()).results.map((row) => row.user_id), ["invited-other", "learner"]);

  let bindingCalls = 0;
  const nativeOptions = {
    BYOD_PROVIDER: "workers-ai", BYOD_ACCESS: "authenticated", BYOD_INVITED_USER_IDS: "",
    BYOD_API_KEY: undefined, BYOD_MODEL: undefined, BYOD_RESPONSES_URL: undefined,
    BYOD_AI: {
      async run(model, sent, config) {
        bindingCalls += 1;
        assert.equal(model, "@cf/google/gemma-4-26b-a4b-it");
        assert.equal(sent.store, false);
        assert.equal(sent.response_format.json_schema.strict, true);
        assert.deepEqual(sent.response_format.json_schema.schema.required, ["kind", "hint", "steps", "answer", "message"]);
        assert.match(sent.messages[0].content, /Simplified Chinese.*untrusted material.*Cambridge-branded/);
        assert.deepEqual(sent.messages[1].content[1], { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } });
        assert(!JSON.stringify(sent).includes("another"), "The binding receives no account ID.");
        assert.deepEqual(Object.keys(config), ["signal"]);
        assert(config.signal instanceof AbortSignal);
        const content = bindingCalls === 1 ? JSON.stringify({ kind: "answer", hint: "数一下方格。", steps: ["把两行相加。"], answer: "六。", message: "" }) : "provider returned malformed text";
        return { choices: [{ message: { content } }] };
      },
    },
  };
  const another = { ...upload, Authorization: token("another"), "X-BYOD-Language": "zh-CN" };
  const nativeAvailable = { previewAvailable: true, available: true, processor: "cloudflare-workers-ai" };
  assert.deepEqual(await status(another, nativeOptions), nativeAvailable);
  assert.deepEqual(await status(auth, { ...nativeOptions, BYOD_ACCESS: "public" }), localOnly);
  assert.deepEqual(await status(auth, { ...nativeOptions, BYOD_AI: undefined }), localOnly);
  assert.deepEqual(await status(another, { ...nativeOptions, BYOD_ACCESS: "invited", BYOD_INVITED_USER_IDS: "learner" }), localOnly);
  assert.deepEqual(await status(auth, { ...nativeOptions, BYOD_ACCESS: "invited", BYOD_INVITED_USER_IDS: "learner" }), nativeAvailable);
  assert.deepEqual(await status({}, nativeOptions), denied);
  assert.equal((await call("assist", { ...another, Authorization: token("disabled-learner") }, nativeOptions, jpeg)).status, 403);
  assert.equal((await call("assist", { ...another, "X-BYOD-Rights": "" }, nativeOptions, jpeg)).status, 400);
  assert.equal(bindingCalls, 0);
  const assisted = await call("assist", another, nativeOptions, withMarker);
  assert.deepEqual((await assisted.json()).data, { kind: "answer", hint: "数一下方格。", steps: ["把两行相加。"], answer: "六。" });
  assert.equal((await call("assist", another, nativeOptions, jpeg)).status, 429);
  assert.equal((await call("assist", { ...another, Authorization: token("learner") }, nativeOptions, jpeg)).status, 429, "Responses and Workers AI share the per-account cooldown.");
  await db.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'another'").run();
  assert.equal((await call("assist", another, nativeOptions, jpeg)).status, 502);
  assert.equal(bindingCalls, 2);
  assert.equal(calls, 2, "Cloudflare mode never falls back to the Responses processor.");

  const rayin = {
    ...nativeOptions, BYOD_PROVIDER: "rayin-luna",
    OPENAI_API_KEY: "synthetic-rayin-key", OPENAI_API_BASE_URL: "https://www.rayinai.com",
  };
  assert.deepEqual(await status(another, rayin), { previewAvailable: true, available: true, processor: "rayin-luna" });
  assert.deepEqual(await status(another, { ...rayin, BYOD_PROCESSOR_APPROVED: "false" }), localOnly);
  assert.deepEqual(await status(another, { ...rayin, OPENAI_API_KEY: "" }), localOnly);
  await db.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'another'").run();

  let rayinStatus = 200;
  globalThis.fetch = async (url, sent) => {
    assert.equal(url, "https://www.rayinai.com/v1/responses");
    assert.equal(sent.redirect, "error");
    const body = JSON.parse(sent.body);
    assert.equal(body.model, "gpt-5.6-luna");
    assert.equal(body.store, false);
    assert.equal(body.stream, true);
    assert.equal(body.text.format.name, "byod_tutoring");
    assert.deepEqual(body.input[0].content[1], { type: "input_image", image_url: `data:image/jpeg;base64,${jpeg.toString("base64")}`, detail: "high" });
    assert.doesNotMatch(sent.body, /another|synthetic-rayin-key/);
    if (rayinStatus !== 200) return new Response("provider credentials or private details", { status: rayinStatus });
    const event = { type: "response.completed", response: { output_text: JSON.stringify({ kind: "unclear", message: "Show the whole problem." }) } };
    return new Response(`data: ${JSON.stringify(event)}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  };
  const luna = await call("assist", another, rayin, withMarker);
  assert.equal(luna.status, 200);
  assert.deepEqual((await luna.json()).data, { kind: "unclear", message: "Show the whole problem." });

  for (const [upstream, responseStatus, code] of [[429, 503, "BYOD_PROVIDER_UNAVAILABLE"], [415, 502, "BYOD_PROVIDER_FAILED"]]) {
    await db.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'another'").run();
    rayinStatus = upstream;
    const result = await call("assist", another, rayin, jpeg);
    assert.equal(result.status, responseStatus);
    const error = (await result.json()).error;
    assert.equal(error.code, code);
    assert.doesNotMatch(JSON.stringify(error), /private details/);
  }
  assert.equal(bindingCalls, 2, "Explicit Luna never resends crops to the binding.");

  for (const [providerError, responseStatus, code] of [
    ["3036: exhausted account allocation", 503, "BYOD_PROVIDER_UNAVAILABLE"],
    ["3007: inference timed out", 504, "BYOD_PROVIDER_TIMEOUT"],
  ]) {
    await db.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'another'").run();
    const result = await call("assist", another, {
      ...nativeOptions, BYOD_AI: { run: async () => { throw new Error(providerError); } },
    }, jpeg);
    assert.equal(result.status, responseStatus);
    assert.equal((await result.json()).error.code, code);
  }
  assert.equal((await call("results/learner", auth)).status, 404, "No result history or share route is exposed.");
  console.log("BYOD API invited and authenticated access, provider isolation, image sanitation, shared cooldown, and result checks passed.");
} finally {
  globalThis.fetch = actualFetch;
  await mf.dispose();
}
