import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";

const dist = resolve(".cloudflare-dist");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  const file = resolve(dist, `.${path}`);
  try {
    if (!file.startsWith(`${dist}${sep}`)) throw new Error("Invalid fixture path");
    const contents = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
    response.end(contents);
  } catch {
    response.writeHead(404).end();
  }
});

const subject = { code: "0625", board: "CIE", qualification: "IGCSE", name: "Physics", nameZh: "物理", capabilities: { onlinePractice: true } };
const syllabus = { id: "syl", kind: "syllabus", title: "Physics outline", examYearStart: 2026, examYearEnd: 2028, metadata: {}, downloadUrl: null };
const thresholds = {
  id: "gt", kind: "other", title: "June grade thresholds", downloadUrl: null,
  metadata: { resourceType: "grade_threshold", year: 2026, season: "s", chinaComponentThresholds: [{ component: "22", maxMarks: 40, grades: { A: 35 } }] },
};
const pastPaper = { slug: "0625_s26_qp_22", subjectCode: "0625", year: 2026, season: "s", paperNumber: 2, variant: 2, qpFileName: "question.pdf" };
const user = { id: "fixture-student", role: "student", displayName: "Student QA" };
const thread = { id: "fixture-thread", title: "Counting strategies", tags: ["competition"], status: "open", postCount: 1, authorName: user.displayName };
const body = "Split the objects by parity.";
let retired = false;
let posted = false;

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await context.addInitScript(() => localStorage.setItem("alevel.authToken", "test-token"));
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    let data = {};
    if (pathname === "/api/auth/me") data = user;
    else if (pathname === "/api/catalog/subjects/0625/overview") data = {
      subject, resources: [syllabus, thresholds], papers: retired ? [] : [pastPaper], questions: [],
    };
    else if (pathname === "/api/meta/cambridge-transition") data = { legacyPapersAvailable: !retired };
    else if (pathname === "/api/byod/status") data = { previewAvailable: true, available: false };
    else if (pathname === "/api/discussions/competition-resources") {
      data = { enabled: true, resources: [{ title: "Organizer guide", url: "https://organizer.example/guide" }] };
    } else if (pathname === "/api/discussions" && request.method() === "POST") {
      posted = true;
      assert.deepEqual(request.postDataJSON(), { section: "competitions", title: thread.title, body });
      data = thread;
    } else if (pathname === "/api/discussions") data = posted ? [thread] : [];
    else if (pathname === "/api/discussions/fixture-thread") {
      data = { thread, posts: [{ id: "fixture-post", authorName: user.displayName, authorId: user.id, body }] };
    } else if (pathname.startsWith("/api/catalog/")) data = [];
    await route.fulfill({ json: { ok: true, data } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const screenshots = process.env.EXPASSWAY_QA_SCREENSHOTS;
  const capture = async (filename) => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, filename) });
  };

  await page.goto(`${base}/pages/subject.html?subject=0625&view=papers&paper=${pastPaper.slug}`);
  await page.getByText(pastPaper.slug, { exact: true }).waitFor();
  await page.getByRole("tab", { name: "Grade thresholds" }).click();
  const thresholdPanel = page.getByRole("tabpanel", { name: "Grade thresholds" });
  await thresholdPanel.getByRole("heading", { name: thresholds.title }).waitFor();
  await thresholdPanel.getByText("View China component grade thresholds").click();
  await thresholdPanel.getByRole("cell", { name: "35" }).waitFor();
  await capture("subject-thresholds-desktop.png");

  retired = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByText("Past papers are no longer available", { exact: false }).waitFor();
  assert.equal(await page.getByRole("tab", { name: "Past papers" }).count(), 0);
  assert.equal(await page.getByRole("link", { name: "Original practice and notes" }).getAttribute("href"), "./original-practice.html?subject=0625");
  await page.getByRole("link", { name: "Study my document" }).waitFor();
  await capture("subject-retired-mobile.png");

  await page.goto(`${base}/pages/community.html?section=competitions`);
  await page.getByRole("link", { name: "Organizer guide" }).waitFor();
  await page.getByRole("button", { name: "New Discussion" }).click();
  assert.equal(await page.locator("#communityAddPhoto").isVisible(), false);
  await page.locator("#communityTitle").fill(thread.title);
  await page.locator("#communityBodyEditor").fill(body);
  await page.locator("#communitySubmitThread").click();
  await page.locator("#communityThreadDetail").getByText(body).waitFor();
  assert.equal(await page.locator("#communityReplyAddPhoto").isVisible(), false);
  await capture("competition-thread-mobile.png");
  assert.deepEqual(errors, []);
  console.log("Subject cutover and competition browser checks passed (1360 and 390 px).");
} finally {
  await browser?.close();
  server.close();
}
