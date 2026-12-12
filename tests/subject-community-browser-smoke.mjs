import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";

const dist = resolve(".cloudflare-dist");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  const path = pathname === "/" ? "/index.html" : pathname;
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
const syllabus = {
  id: "syl", kind: "syllabus", title: "Physics outline", examYearStart: 2026, examYearEnd: 2028, downloadUrl: null,
  metadata: { externalLinks: [{ title: "Physics syllabus PDF", url: "https://cambridge.example/physics-syllabus.pdf" }] },
};
const thresholds = {
  id: "gt", kind: "other", title: "June grade thresholds", downloadUrl: null,
  metadata: { resourceType: "grade_threshold", year: 2026, season: "s", chinaComponentThresholds: [{ component: "22", maxMarks: 40, grades: { A: 35 } }] },
};
const textbook = {
  id: "book", kind: "textbook", title: "Physics coursebook", downloadUrl: null,
  metadata: { linkOnly: true, externalLinks: [{ title: "Physics coursebook publisher", url: "https://publisher.example/coursebook" }] },
};
const pastPaper = { slug: "0625_s26_qp_22", subjectCode: "0625", year: 2026, season: "s", paperNumber: 2, variant: 2, qpFileName: "question.pdf" };
const user = { id: "fixture-student", role: "student", displayName: "Student QA" };
const thread = { id: "fixture-thread", title: "Counting strategies", tags: ["competition"], status: "open", postCount: 1, authorName: user.displayName };
const body = "Split the objects by parity.";
const subjectCodes = ["0455", "0610", "0620", "0625", "0654", "9618", "9696", "9700", "9701", "9702", "9708"];
let retired = false;
let publicOnly = false;
let posted = false;

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await context.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
  await context.addInitScript(() => {
    localStorage.setItem("alevel.authToken", "test-token");
    localStorage.setItem("alevel.language", "en");
  });
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    let data = {};
    if (pathname === "/api/auth/me") data = user;
    else if (pathname === "/api/catalog/subjects") data = [subject];
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/overview") data = {
      subject, resources: [syllabus, thresholds, textbook], papers: retired ? [] : [pastPaper], questions: [],
    };
    else if (pathname.endsWith("/overview")) data = { resources: [], papers: [], questions: [] };
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/china-thresholds") data = {
      available: searchParams.get("year") === "2026" && searchParams.get("season") === "May/June",
      year: 2026, season: "May/June", componentThresholds: thresholds.metadata.chinaComponentThresholds,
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
  page.on("console", (message) => {
    if (message.type() === "error" && message.location().url.startsWith(base)) errors.push(message.text());
  });
  const screenshots = process.env.EXPASSWAY_QA_SCREENSHOTS;
  const capture = async (filename) => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, filename), animations: "disabled" });
  };

  await page.goto(base);
  await page.getByRole("heading", { name: "My Subjects" }).waitFor();
  assert.equal(await page.title(), "ExPassway");
  assert.equal(await page.locator("#homeOriginalPractice").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Original practice and notes" }).count(), 0);
  const physicsCard = page.getByRole("button", { name: "Open the Physics subject hub" });
  await physicsCard.waitFor();
  await capture("home-subjects-desktop.png");
  await physicsCard.click();
  await page.waitForURL(`${base}/pages/subject.html?subject=0625`);
  const syllabusPanel = page.getByRole("tabpanel", { name: "Syllabus" });
  await syllabusPanel.getByRole("heading", { name: syllabus.title }).waitFor();
  assert.equal(await page.title(), "Physics · Subject hub");
  await page.getByRole("heading", { name: "Physics", level: 1 }).waitFor();
  assert.equal(await syllabusPanel.getByRole("link", { name: "Physics syllabus PDF" }).getAttribute("href"), syllabus.metadata.externalLinks[0].url);

  await page.getByRole("tab", { name: "Textbooks" }).click();
  const textbookPanel = page.getByRole("tabpanel", { name: "Textbooks" });
  await textbookPanel.getByRole("heading", { name: textbook.title }).waitFor();
  await textbookPanel.getByRole("heading", { name: "Cambridge IGCSE Physics Student's Book, Third Edition" }).waitFor();
  assert.equal(await textbookPanel.getByRole("link", { name: "Physics coursebook publisher" }).getAttribute("href"), textbook.metadata.externalLinks[0].url);
  await capture("subject-textbooks-desktop.png");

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
  assert.equal(await page.locator("#subjectOriginalPractice").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Original practice and notes" }).count(), 0);
  const byod = page.getByRole("link", { name: "Study my document" });
  await byod.waitFor();
  const lookup = page.getByRole("button", { name: "China components" });
  assert.equal(await page.locator("#subjectByod + #openChinaComponentGuide").count(), 1);
  await lookup.waitFor();
  assert.equal((await byod.boundingBox()).y, (await lookup.boundingBox()).y);
  await capture("subject-retired-mobile.png");
  await lookup.click();
  const lookupDialog = page.getByRole("dialog", { name: "China component quick lookup" });
  await lookupDialog.waitFor();
  const lookupSubject = lookupDialog.getByLabel("Subject");
  assert.equal(await lookupSubject.inputValue(), subject.code);
  await lookupDialog.getByRole("row", { name: /Paper 2.*Extended.*22.*Multiple Choice/ }).waitFor();
  await lookupDialog.getByRole("cell", { name: "35" }).waitFor();
  const tableFits = await lookupDialog.locator("#chinaComponentTableWrap")
    .evaluate((table) => table.scrollWidth <= table.clientWidth + 1);
  assert.equal(tableFits, true);
  await capture("subject-china-components-mobile.png");
  await lookupSubject.selectOption("9702");
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*37 \/ 38.*Advanced Practical Skills/ }).waitFor();
  const lookupYear = lookupDialog.getByLabel("Year");
  await lookupYear.selectOption("2024");
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*33 \/ 34.*Advanced Practical Skills/ }).waitFor();
  await lookupYear.selectOption("2026");
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();
  await lookupDialog.waitFor({ state: "hidden" });
  await lookup.click();
  await lookupDialog.getByRole("row", { name: /Paper 2.*Extended.*22.*Multiple Choice/ }).waitFor();
  assert.equal(await lookupSubject.inputValue(), subject.code);
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();
  await page.locator("#subjectLanguage").click();
  await page.getByRole("heading", { name: "物理", level: 1 }).waitFor();
  assert.equal(await page.title(), "物理 · 学科中心");
  await page.getByRole("button", { name: "中国卷别快查" }).click();
  const chineseLookup = page.getByRole("dialog", { name: "中国卷别快查" });
  assert.equal(await chineseLookup.getByLabel("科目").inputValue(), subject.code);
  await chineseLookup.getByRole("row", { name: /Paper 2.*拓展.*22.*选择题/ }).waitFor();
  await capture("subject-china-components-zh-mobile.png");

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

  publicOnly = true;
  for (const code of subjectCodes) {
    await page.goto(`${base}/pages/subject.html?subject=${code}`, { waitUntil: "domcontentloaded" });
    for (const [tabName, linkName] of [
      ["Syllabus", "View official syllabuses"],
      ["Grade thresholds", "View official grade threshold tables"],
      ["Textbooks", "View Cambridge-endorsed textbooks"],
    ]) {
      await page.getByRole("tab", { name: tabName }).click();
      const panel = page.getByRole("tabpanel", { name: tabName });
      const link = panel.getByRole("link", { name: linkName });
      await link.waitFor();
      const source = new URL(await link.getAttribute("href"));
      assert.equal(source.origin, "https://www.cambridgeinternational.org");
      if (tabName === "Grade thresholds") {
        assert.match(source.pathname, /\/grade-threshold-tables\/$/);
        const pdf = panel.locator(`a[href$="-${code}-june-2026-grade-threshold-table.pdf"]`);
        await pdf.waitFor();
      } else {
        assert.match(source.pathname, new RegExp(`-${code}/`));
        if (tabName === "Textbooks") {
          const publisher = panel.getByRole("link", { name: "View publisher", exact: true });
          await publisher.waitFor();
          assert.match(await publisher.getAttribute("href"), /^https:\/\//);
        }
      }
    }
    await page.getByRole("button", { name: "China components" }).click();
    const dialog = page.getByRole("dialog", { name: "China component quick lookup" });
    assert.equal(await dialog.getByLabel("Subject").inputValue(), code);
    await dialog.locator("#chinaComponentTableWrap tbody tr").first().waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(`Homepage, ${subjectCodes.length} subject resource tabs and China component lookups, and competition browser checks passed (1360 and 390 px).`);
} finally {
  await browser?.close();
  server.close();
}
