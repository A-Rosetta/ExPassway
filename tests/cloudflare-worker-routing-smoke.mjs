import "./fixtures/pre-retirement-clock.mjs";
import assert from "node:assert/strict";
import worker from "../cloudflare/worker.js";
import { CAMBRIDGE_RETIREMENT_AT, cambridgeTransition } from "../shared/cambridge-transition.js";

const env = {
  AUTH_SECRET: "test-only-auth-secret-with-at-least-32-bytes",
  ASSETS: {
    fetch() {
      return new Response("asset fallback", { status: 404 });
    },
  },
};

const response = await worker.fetch(new Request("https://expassway.test/api/paper-builder/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ curriculumVersion: "bio-version", sections: [] }),
}), env);

const payload = await response.json();
assert.equal(response.status, 401);
assert.equal(payload.error.code, "UNAUTHORIZED");

const searchResponse = await worker.fetch(
  new Request("https://expassway.test/api/paper-builder/questions?subjectCode=0610"),
  env,
);
const searchPayload = await searchResponse.json();
assert.equal(searchResponse.status, 401);
assert.equal(searchPayload.error.code, "UNAUTHORIZED");

const practiceResponse = await worker.fetch(new Request("https://expassway.test/api/structured-practice/papers/9618_s24_qp_13"), env);
assert.equal(practiceResponse.status, 401);
assert.equal((await practiceResponse.json()).error.code, "UNAUTHORIZED");

const deadline = Date.parse(CAMBRIDGE_RETIREMENT_AT);
assert.equal(cambridgeTransition(env, deadline - 1).open, true);
assert.equal(cambridgeTransition(env, deadline).open, false);
assert.equal(cambridgeTransition({ CAMBRIDGE_RETIREMENT_AT: "2030-01-01T00:00:00Z" }, deadline).open, false);
assert.equal(cambridgeTransition({ CAMBRIDGE_RETIREMENT_AT: "invalid" }, deadline - 1).open, false);
assert.equal(cambridgeTransition({ CAMBRIDGE_PAPERS_HIDDEN: "true" }, deadline - 1).open, false);
assert.equal(cambridgeTransition({ CAMBRIDGE_PAPERS_HIDDEN: "false" }, deadline - 1).open, true);
assert.equal(cambridgeTransition({ CAMBRIDGE_TRANSITION_ALLOWLIST: "{" }, deadline - 1).unrestricted, false);

const paper = "0625_s23_qp_21";
const figure = `/assets/exam-question-images/cie-igcse-physics-0625/papers/${paper}/q01.png`;
const retiredEnv = { ...env, CAMBRIDGE_RETIREMENT_AT: "2026-01-01T00:00:00Z" };
for (const path of [
  figure,
  `/assets%2Fexam-question-images%2Fcie-igcse-physics-0625%2Fpapers%2F${paper}%2Fq01.png`,
  `/api/catalog/papers/${paper}/download/qp`,
  `/api/catalog/papers/${paper}/download/ms`,
  `/api/catalog/papers/${paper}/questions`,
  `/api/content/question-data/cie-igcse-physics-0625/data/${paper}.json`,
  `/api/content/question-images/cie-igcse-physics-0625/${paper}/q01.png`,
  `/api/structured-practice/papers/${paper}`,
  "/api/question-hints/legacy-question",
  "/api/questions/legacy-question",
  "/api/paper-builder/questions?subjectCode=0625",
]) {
  const response = await worker.fetch(new Request(`https://expassway.test${path}`), retiredEnv);
  assert.equal(response.status, 410, path);
  assert.match(response.headers.get("Cache-Control"), /no-store/, path);
  assert.equal((await response.json()).error.code, "CAMBRIDGE_PAPER_RETIRED", path);
}
const head = await worker.fetch(new Request(`https://expassway.test${figure}`, { method: "HEAD" }), retiredEnv);
assert.equal(head.status, 410);
assert.equal(await head.text(), "");
const publicCatalog = await worker.fetch(new Request(`https://expassway.test/api/catalog/subjects/0625/papers`), retiredEnv);
assert.deepEqual((await publicCatalog.json()).data, []);
const status = await worker.fetch(new Request(`https://expassway.test/api/meta/cambridge-transition?paper=${paper}`), retiredEnv);
assert.deepEqual((await status.json()).data, {
  legacyPapersAvailable: false,
  legacyPracticeAvailable: false,
  legacyPaperPracticeAvailable: false,
  retirementAt: "2026-01-01T00:00:00.000Z",
});

const scopedEnv = { ...env, CAMBRIDGE_TRANSITION_ALLOWLIST: JSON.stringify({
  papers: { [paper]: { qp: true, ms: "2026-11-01T00:00:00Z", questionImages: true } },
  static: { [figure]: true },
}) };
const scope = cambridgeTransition(scopedEnv);
assert.equal(scope.paperGranted(paper, "qp"), true);
assert.equal(scope.paperGranted(paper, "ms"), false);
assert.equal(scope.paperGranted(paper, "markSchemeImages"), false);
assert.equal(scope.unrestricted, false);
assert.equal(scope.staticGranted(figure), true);
assert.equal(scope.resourceGranted({ id: "report", kind: "other", metadata: '{"resourceType":"examiner_report"}' }), false);
assert.equal(scope.resourceGranted({ id: "report-file", kind: "other", storage_key: "resources/0625_s23_er.pdf" }), false);
assert.equal(scope.resourceGranted({ id: "threshold", kind: "other", metadata: '{"resourceType":"grade_threshold"}' }), true);
const blockedMarkSchemeImage = await worker.fetch(new Request(`https://expassway.test/api/content/question-images/cie-igcse-physics-0625/${paper}/ms-q01-01.png`), scopedEnv);
assert.equal(blockedMarkSchemeImage.status, 410);

console.log("Cloudflare paper-builder worker routing checks passed.");
