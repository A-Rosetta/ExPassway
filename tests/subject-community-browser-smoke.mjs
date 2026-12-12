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
const expiredSyllabus = {
  ...syllabus, id: "expired-syl", title: "Expired Physics outline", examYearStart: 2024, examYearEnd: 2026,
  metadata: { externalLinks: [{ title: "Expired Physics syllabus PDF", url: "https://cambridge.example/physics-syllabus-2026.pdf" }] },
};
const thresholds = {
  id: "gt", kind: "other", title: "June grade thresholds", downloadUrl: null,
  metadata: { resourceType: "grade_threshold", year: 2026, season: "s", chinaComponentThresholds: [{ component: "22", maxMarks: 40, grades: { A: 35, F: 12, G: 0 } }] },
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
const unavailableThresholdRequest = (url) => url.pathname === "/api/catalog/subjects/9702/china-thresholds"
  && url.searchParams.get("year") === "2024" && url.searchParams.get("season") === "May/June";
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
    const url = new URL(request.url());
    const { pathname, searchParams } = url;
    if (unavailableThresholdRequest(url)) {
      await route.fulfill({ status: 503, json: { ok: false, error: { message: "Temporarily unavailable" } } });
      return;
    }
    let data = {};
    if (pathname === "/api/auth/me") data = user;
    else if (pathname === "/api/catalog/subjects") data = [subject];
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/overview") data = {
      subject, resources: [syllabus, expiredSyllabus, thresholds, textbook], papers: retired ? [] : [pastPaper], questions: [],
    };
    else if (pathname.endsWith("/overview")) data = { resources: [], papers: [], questions: [] };
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/china-thresholds") data = {
      available: searchParams.get("year") === "2026" && searchParams.get("season") === "May/June",
      year: 2026, season: "May/June", componentThresholds: thresholds.metadata.chinaComponentThresholds,
      optionThresholds: [{ option: "AX", components: ["22", "42", "62"], maxMarks: 200, grades: { A: 145 } }],
    };
    else if (!publicOnly && pathname === "/api/catalog/subjects/0654/china-thresholds") data = {
      available: true, year: 2026, season: "May/June",
      optionThresholds: [{ option: "AX", components: ["22", "42", "62"], maxMarks: 200, grades: { "A*A*": 176, GG: 20 } }],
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
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    const { url } = message.location();
    if (message.type() !== "error" || !url.startsWith(base)) return;
    if (message.text().includes("503") && unavailableThresholdRequest(new URL(url))) return;
    errors.push(message.text());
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
  await page.getByRole("button", { name: "China components" }).click();
  const homeLookup = page.getByRole("dialog", { name: "China component quick lookup" });
  await homeLookup.getByLabel("Subject").selectOption(subject.code);
  await homeLookup.getByRole("button", { name: "Grade threshold quick lookup" }).click();
  await homeLookup.getByRole("link", { name: "Official grade threshold PDF" }).waitFor();
  await homeLookup.getByRole("button", { name: "Close component lookup" }).click();
  await physicsCard.click();
  await page.waitForURL(`${base}/pages/subject.html?subject=0625`);
  const syllabusPanel = page.getByRole("tabpanel", { name: "Syllabus" });
  await syllabusPanel.getByRole("heading", { name: syllabus.title }).waitFor();
  assert.equal(await page.title(), "Physics · Subject hub");
  await page.getByRole("heading", { name: "Physics", level: 1 }).waitFor();
  assert.equal(await syllabusPanel.getByRole("link", { name: "Physics syllabus PDF" }).getAttribute("href"), syllabus.metadata.externalLinks[0].url);
  assert.equal(await syllabusPanel.getByRole("heading", { name: expiredSyllabus.title }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("link", { name: "2023–2025 (PDF)" }).count(), 0);
  await syllabusPanel.getByRole("link", { name: "2026–2028 (PDF)" }).waitFor();
  await syllabusPanel.getByRole("link", { name: "2029 (PDF)" }).waitFor();
  assert.equal(await page.getByRole("tab", { name: "Textbooks" }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("heading", { name: textbook.title }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("link", { name: "View publisher" }).count(), 0);
  const endorsed = syllabusPanel.getByRole("link", { name: "View Cambridge-endorsed textbooks" });
  await endorsed.waitFor();
  assert.equal(await endorsed.count(), 1);
  assert.equal(await endorsed.getAttribute("href"), "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-physics-0625/endorsed-resources/");
  assert.equal(await syllabusPanel.getByRole("link").last().getAttribute("href"), await endorsed.getAttribute("href"));
  await endorsed.scrollIntoViewIfNeeded();
  await capture("subject-syllabus-desktop.png");

  await page.goto(`${base}/pages/subject.html?subject=9696&view=textbooks`);
  assert.equal(await page.getByRole("tab", { name: "Syllabus" }).getAttribute("aria-selected"), "true");
  await page.getByRole("link", { name: "2027–2029 (PDF)" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "2025–2026 (PDF)" }).count(), 0);

  await page.clock.setFixedTime(new Date("2026-11-15T12:00:00Z"));
  await page.reload();
  await page.getByRole("link", { name: "2025–2026 (PDF)" }).waitFor();
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));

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
  const tableFits = await lookupDialog.locator("#chinaComponentTableWrap")
    .evaluate((table) => table.scrollWidth <= table.clientWidth + 1);
  assert.equal(tableFits, true);
  await capture("subject-china-components-mobile.png");
  await lookupDialog.getByRole("button", { name: "Grade threshold quick lookup" }).click();
  const chinaThresholdHeading = lookupDialog.getByRole("heading", { name: "China component grade thresholds" });
  assert.equal(await chinaThresholdHeading.evaluate((heading) => document.activeElement === heading), true);
  const raw = lookupDialog.getByRole("region", { name: "Individual components (raw marks)" });
  await raw.getByRole("cell", { name: "35" }).waitFor();
  await raw.getByRole("columnheader", { name: "F", exact: true }).waitFor();
  await raw.getByRole("columnheader", { name: "G", exact: true }).waitFor();
  await raw.getByRole("cell", { name: "0", exact: true }).waitFor();
  assert.equal(await raw.getByRole("columnheader", { name: "A*", exact: true }).count(), 0);
  const weighted = lookupDialog.getByRole("region", { name: "Examination combinations (weighted marks)" });
  await weighted.getByRole("row", { name: /AX.*22 \+ 42 \+ 62.*200.*145/ }).waitFor();
  assert.equal(await weighted.getByRole("cell", { name: "145" }).evaluate((cell) => {
    const clip = cell.closest("[role=region]").getBoundingClientRect();
    const value = cell.getBoundingClientRect();
    return value.left >= clip.left && value.right <= clip.right;
  }), true);
  const officialPdf = lookupDialog.getByRole("link", { name: "Official grade threshold PDF" });
  const officialIndex = lookupDialog.getByRole("link", { name: "Official grade threshold tables" });
  await officialPdf.waitFor();
  await officialIndex.waitFor();
  assert.match(await officialPdf.getAttribute("href"), /-0625-june-2026-grade-threshold-table\.pdf$/);
  await capture("subject-china-threshold-lookup-mobile.png");
  await lookupSubject.selectOption("0654");
  await weighted.getByRole("columnheader", { name: "A*A*", exact: true }).waitFor();
  await weighted.getByRole("columnheader", { name: "GG", exact: true }).waitFor();
  await weighted.getByRole("cell", { name: "176", exact: true }).waitFor();
  await lookupSubject.selectOption("9702");
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*37 \/ 38.*Advanced Practical Skills/ }).waitFor();
  await lookupDialog.getByText("No inline table is available for this selection.", { exact: false }).waitFor();
  assert.match(await officialPdf.getAttribute("href"), /-9702-june-2026-grade-threshold-table\.pdf$/);
  assert.equal(await lookupDialog.getByRole("cell", { name: "145" }).count(), 0);
  const lookupYear = lookupDialog.getByLabel("Year");
  const unavailableThreshold = page.waitForResponse((response) => unavailableThresholdRequest(new URL(response.url())));
  await lookupYear.selectOption("2024");
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*33 \/ 34.*Advanced Practical Skills/ }).waitFor();
  assert.equal((await unavailableThreshold).status(), 503);
  await lookupDialog.getByText("The inline table could not be loaded.", { exact: false }).waitFor();
  assert.match(await officialPdf.getAttribute("href"), /-9702-june-2024-grade-threshold-table\.pdf$/);
  const lookupSeries = lookupDialog.getByLabel("Series");
  await lookupSeries.selectOption("October/November");
  await officialIndex.waitFor();
  assert.match(await officialIndex.getAttribute("href"), /\/grade-threshold-tables\/november-2024\/$/);
  assert.equal(await officialPdf.count(), 0);
  await lookupYear.selectOption("2026");
  assert.match(await officialIndex.getAttribute("href"), /\/grade-threshold-tables\/$/);
  await lookupSeries.selectOption("February/March");
  assert.match(await officialIndex.getAttribute("href"), /\/grade-threshold-tables\/march-2026\/$/);
  await lookupSeries.selectOption("May/June");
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
    const syllabusTab = page.getByRole("tabpanel", { name: "Syllabus" });
    for (const linkName of ["View official syllabuses", "View Cambridge-endorsed textbooks"]) {
      const link = syllabusTab.getByRole("link", { name: linkName });
      await link.waitFor();
      const source = new URL(await link.getAttribute("href"));
      assert.equal(source.origin, "https://www.cambridgeinternational.org");
      assert.match(source.pathname, new RegExp(`-${code}/`));
    }
    assert.equal(await page.getByRole("tab", { name: "Textbooks" }).count(), 0);
    await page.getByRole("tab", { name: "Grade thresholds" }).click();
    const thresholdTab = page.getByRole("tabpanel", { name: "Grade thresholds" });
    const thresholdIndex = thresholdTab.getByRole("link", { name: "View official grade threshold tables" });
    await thresholdIndex.waitFor();
    assert.match(await thresholdIndex.getAttribute("href"), /^https:\/\/www\.cambridgeinternational\.org\/.*\/grade-threshold-tables\/$/);
    await thresholdTab.locator(`a[href$="-${code}-june-2026-grade-threshold-table.pdf"]`).waitFor();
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
