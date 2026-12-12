import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleOriginalPracticeRequest } from "../cloudflare/original-practice-api.js";
import { originalPracticeBankMaxBytes } from "../shared/original-practice-content.js";

const secret = "test-only-original-practice-auth-secret";
const key = "editorial/original-practice/0625.json";
const copy = (value) => ({ en: value, zh: value });
const source = copy("Synthetic test fixture");
const baseQuestion = {
  type: "mcq",
  source,
  difficulty: "introductory",
  marks: 1,
  stem: copy("fixture"),
  options: ["A", "B", "C", "D"],
  correctIndex: 2,
  explanation: copy("synthetic solution"),
};
const fixture = {
  schemaVersion: 1,
  code: "0625",
  version: "2026-2028-v1",
  privateVersionMetadata: "internal root field",
  topics: [{
    id: "fixture-topic",
    sectionCode: "1.2",
    title: copy("Fixture topic"),
    privateTopicMetadata: "internal topic field",
    note: {
      approved: false,
      source,
      concept: copy("draft note body"),
      example: copy("fixture example"),
      pitfall: copy("fixture pitfall"),
    },
    questions: [
      { ...baseQuestion, id: "original-0625-fixture-public", approved: true, privateGradingMetadata: "internal question field" },
      { ...baseQuestion, id: "original-0625-fixture-draft", stem: copy("draft question body"), approved: false },
    ],
  }],
};
const objectReads = [];
const env = {
  AUTH_SECRET: secret,
  DB: {
    prepare() {
      return {
        bind(id) {
          return { first: () => ({ id, role: id === "editor" ? "admin" : "student" }) };
        },
      };
    },
  },
  PRIVATE_IMPORTS_BUCKET: {
    get(objectKey) {
      objectReads.push(objectKey);
      if (objectKey !== key) return null;
      const json = JSON.stringify(fixture);
      return { json: async () => JSON.parse(json), size: Buffer.byteLength(json) };
    },
  },
};

function authorization(id) {
  const payload = Buffer.from(JSON.stringify({
    sub: id,
    role: "admin",
    exp: Math.floor(Date.now() / 1000) + 60,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { Authorization: "Bearer " + payload + "." + signature };
}

async function request(path, { headers, method = "GET", environment = env } = {}) {
  const response = await handleOriginalPracticeRequest(
    new Request("https://expassway.test/api/original-practice/" + path, { headers, method }), environment,
  );
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  return { response, payload: method !== "HEAD" ? await response.json() : await response.text() };
}

assert.equal((await request("0625?review=1")).response.status, 401);
assert.equal((await request("0625?review=1", { headers: authorization("student") })).response.status, 403);
assert.equal((await request("0000")).response.status, 404);
assert.equal((await request("0625", { method: "POST" })).response.status, 405);
assert.deepEqual(objectReads, []);

const anonymous = await request("0625");
const [publicTopic] = anonymous.payload.data.topics;
assert.equal(anonymous.response.status, 200);
assert.equal(anonymous.payload.data.available, true);
assert.equal(anonymous.payload.data.status, "available");
assert.equal(anonymous.payload.data.subject.code, "0625");
assert.equal(publicTopic.note, null);
assert.deepEqual(publicTopic.questions.map((entry) => entry.id), ["original-0625-fixture-public"]);
assert.doesNotMatch(JSON.stringify(anonymous.payload), /draft (?:note|question) body|internal .* field/);

const review = await request("0625?review=1", { headers: authorization("editor") });
assert.equal(review.response.status, 200);
assert.equal(review.payload.data.review, true);
assert.equal(review.payload.data.status, "available");
assert.equal(review.payload.data.topics[0].questions.length, 2);
assert.equal(review.payload.data.topics[0].note.concept.en, "draft note body");
assert.deepEqual(objectReads, [key, key]);

const missing = await request("9618");
assert.equal(missing.payload.data.subject.code, "9618");
assert.equal(missing.payload.data.available, false);
assert.equal(missing.payload.data.status, "pending");
assert.deepEqual(missing.payload.data.topics, []);
assert.equal(objectReads.at(-1), "editorial/original-practice/9618.json");
assert.equal((await request("0625", { method: "HEAD", environment: {} })).payload, "");
assert.deepEqual((await request("0625", { environment: {} })).payload.data.topics, []);

const missingReview = await request("9618?review=1", { headers: authorization("editor") });
assert.equal(missingReview.response.status, 200);
assert.equal(missingReview.payload.data.status, "missingBank");
assert.equal(missingReview.payload.data.available, false);
assert.deepEqual(missingReview.payload.data.topics, []);

fixture.topics[0].questions[0].approved = false;
const pendingDrafts = await request("0625");
assert.equal(pendingDrafts.payload.data.status, "pending");
assert.equal(pendingDrafts.payload.data.available, false);
assert.deepEqual(pendingDrafts.payload.data.topics, []);
assert.equal((await request("0625?review=1", { headers: authorization("editor") })).payload.data.status, "available");

fixture.topics[0].note.approved = true;
const notesOnly = await request("0625");
assert.equal(notesOnly.payload.data.topics[0].note.approved, true);
assert.deepEqual(notesOnly.payload.data.topics[0].questions, []);

fixture.topics[0].questions[1].figure = { svg: '<svg xmlns="http://www.w3.org/2000/svg" onload="1"></svg>', alt: copy("invalid figure") };
const invalid = await request("0625");
assert.equal(invalid.response.status, 503);
assert.equal(invalid.payload.error.code, "ORIGINAL_PRACTICE_UNAVAILABLE");
assert.doesNotMatch(JSON.stringify(invalid.payload), /fixture|draft|onload/);

const large = await request("0625", {
  environment: {
    ...env,
    PRIVATE_IMPORTS_BUCKET: {
      get: () => ({ size: originalPracticeBankMaxBytes("0625") + 1, json: () => assert.fail("Oversized body should not be read") }),
    },
  },
});
assert.equal(large.response.status, 503);

console.log("Original practice private editorial storage smoke passed.");
