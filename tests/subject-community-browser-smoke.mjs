import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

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
  metadata: { resourceType: "grade_threshold", year: 2026, season: "s", externalLinks: [{ title: "Threshold PDF", url: "https://cambridge.example/threshold.pdf" }], chinaComponentThresholds: [{ component: "22", maxMarks: 40, grades: { A: 35, F: 12, G: 0 } }] },
};
const textbook = {
  id: "book", kind: "textbook", title: "Physics coursebook", downloadUrl: null,
  metadata: { linkOnly: true, externalLinks: [{ title: "Physics coursebook publisher", url: "https://publisher.example/coursebook" }] },
};
const pastPaper = { slug: "0625_s26_qp_22", subjectCode: "0625", year: 2026, season: "s", paperNumber: 2, variant: 2, qpFileName: "question.pdf" };
const user = { id: "fixture-student", role: "student", displayName: "Student QA" };
const thread = { id: "fixture-thread", title: "Counting strategies", tags: ["competition"], status: "open", postCount: 1, authorName: user.displayName };
const subjectThread = { ...thread, id: "fixture-physics-thread", title: "Comparing fields", subjectCode: "0625", tags: ["topic"] };
const body = "Split the objects by parity.";
const subjectCodes = ["0455", "0610", "0620", "0625", "0654", "9618", "9696", "9700", "9701", "9702", "9708"];
const sciencePaperRoute = "Core candidates take Papers 1 and 3. Extended candidates take Papers 2 and 4. Both routes choose either Paper 5 or Paper 6. Paper 5 requires a supervised laboratory.";
const igcsePaperCounts = new Map([["0455", 2], ["0610", 6], ["0620", 6], ["0625", 6], ["0654", 6]]);
const catalogueComponent = {
  paperNumber: 3, name: "Advanced Practical Skills", paperType: "practical", durationMinutes: 120, totalMarks: 40,
};
const computerScienceComponents = [
  { paperNumber: 1, name: "Theory Fundamentals", paperType: "structured", durationMinutes: 90, totalMarks: 75 },
  { paperNumber: 2, name: "Fundamental Problem-solving and Programming Skills", paperType: "structured", durationMinutes: 120, totalMarks: 75 },
  { paperNumber: 3, name: "Advanced Theory", paperType: "structured", durationMinutes: 90, totalMarks: 75 },
  { paperNumber: 4, name: "Practical", paperType: "practical", durationMinutes: 150, totalMarks: 75 },
];
const practiceSubjects = new Map([
  ["0625", { qualification: "IGCSE", name: { en: "Physics", zh: "物理" }, examYears: [2026, 2027, 2028] }],
  ["9618", { qualification: "AS & A Level", name: { en: "Computer Science", zh: "计算机科学" }, examYears: [2027, 2028, 2029] }],
]);
const practiceRequests = new Map();
const practiceTopic = {
  id: "fixture-practice-topic", paperType: "theory", sectionCode: "1",
  title: { en: "Motion practice", zh: "运动练习" },
  questions: [],
};
const unavailableThresholdRequest = (url) => url.pathname === "/api/catalog/subjects/9702/china-thresholds"
  && url.searchParams.get("year") === "2024" && url.searchParams.get("season") === "May/June";
let retired = false;
let physicsChinaRequests = 0;
let publicOnly = false;
let posted = false;

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await context.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
  // The shared translation script may come from a different cached release.
  await context.route("**/scripts/i18n.js?*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/^\s*subject(?:Science|ComputerScience)PaperRoutes:.*$/gm, "");
    await route.fulfill({ response, body });
  });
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
    else if (pathname.startsWith("/api/original-practice/")) {
      const code = pathname.split("/").at(-1);
      assert.ok(practiceSubjects.has(code), `Unexpected practice bank for ${code}`);
      practiceRequests.set(code, (practiceRequests.get(code) || 0) + 1);
      data = { subject: { code, ...practiceSubjects.get(code) }, topics: [practiceTopic] };
    }
    else if (pathname === "/api/catalog/subjects") data = [subject];
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/overview") data = {
      subject, resources: [syllabus, expiredSyllabus, thresholds, textbook], papers: retired ? [] : [pastPaper], questions: [],
    };
    else if (pathname.endsWith("/overview")) data = {
      components: pathname.includes("/9618/") ? computerScienceComponents : [catalogueComponent],
      resources: [], papers: [], questions: [],
    };
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/grade-thresholds") data = {
      available: searchParams.get("year") === "2026" && searchParams.get("season") === "May/June",
      year: 2026, season: "May/June",
      componentThresholds: [{ component: "21", maxMarks: 40, grades: { A: 34 } }, ...thresholds.metadata.chinaComponentThresholds],
    };
    else if (!publicOnly && pathname === "/api/catalog/subjects/0625/china-thresholds") {
      physicsChinaRequests += 1;
      data = {
        available: searchParams.get("year") === "2026" && searchParams.get("season") === "May/June",
        year: 2026, season: "May/June", sourceUrl: "https://cambridge.example/threshold.pdf", componentThresholds: thresholds.metadata.chinaComponentThresholds,
        optionThresholds: [{ option: "AX", components: ["22", "42", "62"], maxMarks: 200, grades: { A: 145 } }],
      };
    }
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
    } else if (pathname === "/api/discussions") {
      if (searchParams.get("syllabus") === "0625") {
        assert.equal(searchParams.has("paper"), false);
        data = [subjectThread];
      } else data = searchParams.get("section") === "competitions" && posted ? [thread] : [];
    }
    else if (pathname === "/api/discussions/fixture-physics-thread") {
      data = { thread: subjectThread, posts: [{ id: "fixture-physics-post", authorName: user.displayName, authorId: user.id, body: "Compare the direction of the field at A and B." }] };
    }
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
  assert.equal(await page.title(), "ExPassWay");
  assert.equal(await page.getByRole("link", { name: "ExPassWay", exact: true }).textContent().then((text) => text.trim().replace(/\s+/g, " ")), "E ExPassWay");
  assert.equal(await page.locator("#homeOriginalPractice").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Original practice and notes" }).count(), 0);
  const physicsCard = page.getByRole("button", { name: "Open the Physics subject hub" });
  await physicsCard.waitFor();
  await capture("home-subjects-desktop.png");
  assert.equal(await page.getByRole("button", { name: "China components" }).count(), 0);
  assert.equal(await page.locator("#homeByod").count(), 0);
  await physicsCard.click();
  await page.waitForURL(`${base}/pages/subject.html?subject=0625`);
  assert.equal(await page.getByRole("link", { name: "ExPassWay", exact: true }).locator("[data-i18n]").textContent(), "ExPassWay");
  const navigation = page.getByRole("tablist", { name: "Subject sections" });
  const practiceTab = navigation.getByRole("tab", { name: "Exam practice" });
  const syllabusTabButton = navigation.getByRole("tab", { name: "Syllabus" });
  const forumTabButton = navigation.getByRole("tab", { name: "Subject discussions" });
  const practicePanel = page.getByRole("tabpanel", { name: "Exam practice" });
  await practicePanel.getByRole("link", { name: /Motion practice/ }).waitFor();
  const components = page.getByRole("region", { name: "Paper components" });
  assert.equal(await components.locator(".component-card").count(), 6);
  assert.ok((await page.locator("#subjectTitle").boundingBox()).y < (await components.boundingBox()).y);
  assert.ok((await components.boundingBox()).y < (await navigation.boundingBox()).y);
  assert.deepEqual(await components.locator(".component-card__marks").allTextContents(), [
    "45 minutes · 40 marks", "45 minutes · 40 marks", "75 minutes · 80 marks",
    "75 minutes · 80 marks", "75 minutes · 40 marks", "60 minutes · 40 marks",
  ]);
  assert.equal(await components.locator(".subject-components__route").textContent(), sciencePaperRoute);
  assert.equal(await components.locator(".subject-components__route").evaluate((route) =>
    getComputedStyle(route).color === getComputedStyle(route.closest("body")).color
    && parseInt(getComputedStyle(route).borderInlineStartWidth, 10) > 0), true);
  assert.equal(await practiceTab.getAttribute("aria-selected"), "true");
  assert.equal(await page.locator("iframe").count(), 0);
  await capture("subject-exam-practice-desktop.png");
  await practiceTab.press("ArrowRight");
  assert.equal(await syllabusTabButton.getAttribute("aria-selected"), "true");
  assert.equal(new URL(page.url()).pathname, "/pages/subject.html");
  assert.equal(await practicePanel.count(), 0);
  const syllabusPanel = page.getByRole("tabpanel", { name: "Syllabus" });
  await syllabusPanel.getByRole("heading", { name: "Exam years 2026–2028" }).waitFor();
  assert.equal(await page.title(), "Physics · Subject hub");
  await page.getByRole("heading", { name: "Physics", level: 1 }).waitFor();
  const currentEdition = syllabusPanel.locator('details[data-exam-years="2026–2028"]');
  const newEdition = syllabusPanel.locator('details[data-exam-years="2029"]');
  assert.equal(await currentEdition.locator(".syllabus-topic p").count(), 6);
  assert.equal(await currentEdition.evaluate((details) => details.open), true);
  assert.equal(await syllabusPanel.locator("details[open]").count(), 1);
  assert.equal(await page.locator("#subjectReadiness, #subjectBuilder, [data-view=papers]").count(), 0);
  const heroActions = page.locator(".subject-hero__actions");
  await heroActions.getByRole("link", { name: "Study my document" }).waitFor();
  const assertNavigation = async () => {
    const tabs = await navigation.getByRole("tab").all();
    const bounds = await Promise.all(tabs.map((tab) => tab.boundingBox()));
    const sameRow = bounds.slice(1).flatMap((tab, index) => Math.abs(tab.y - bounds[index].y) < 1 ? [tab.x - bounds[index].x - bounds[index].width] : []);
    assert.ok(sameRow.every((gap) => gap > 0 && Math.abs(gap - sameRow[0]) < 1));
    assert.deepEqual(await navigation.getByRole("tab").evaluateAll((items) => items.map(({ dataset }) => dataset.view)),
      ["practice", "syllabus", "thresholds", "forum", "notebook", "analysis"]);
  };
  await assertNavigation();
  const actionYs = await heroActions.locator(".btn-secondary").evaluateAll((items) => items.map((item) => item.getBoundingClientRect().y));
  assert.ok(Math.max(...actionYs) - Math.min(...actionYs) < 4);
  const titleBounds = await page.locator("#subjectTitle").boundingBox();
  const studyBounds = await heroActions.getByRole("link", { name: "Study my document" }).boundingBox();
  assert.ok(Math.abs((titleBounds.y + titleBounds.height / 2) - (studyBounds.y + studyBounds.height / 2)) < 2, JSON.stringify({ titleBounds, studyBounds }));
  assert.equal(await page.locator("#subjectSubtitle").count(), 0);
  await currentEdition.locator(".syllabus-topic p").first().waitFor();
  const saveSyllabus = currentEdition.locator("..").getByRole("button", { name: "Save syllabus PDF" });
  const [syllabusHeadingBounds, syllabusButtonBounds] = await Promise.all([
    currentEdition.getByRole("heading", { name: "Exam years 2026–2028" }).boundingBox(), saveSyllabus.boundingBox(),
  ]);
  assert.ok(Math.abs(syllabusHeadingBounds.y + syllabusHeadingBounds.height / 2 - syllabusButtonBounds.y - syllabusButtonBounds.height / 2) < 5);
  assert.ok(syllabusButtonBounds.x > syllabusHeadingBounds.x + syllabusHeadingBounds.width);
  const [syllabusDownload] = await Promise.all([
    page.waitForEvent("download"),
    saveSyllabus.click(),
  ]);
  assert.equal(syllabusDownload.suggestedFilename(), "0625-syllabus-2026-2028-en.pdf");
  const syllabusBytes = await readFile(await syllabusDownload.path());
  assert.equal(syllabusBytes.subarray(0, 5).toString(), "%PDF-");
  const syllabusPdfTask = getDocument({
    data: new Uint8Array(syllabusBytes),
    standardFontDataUrl: `${resolve("node_modules/pdfjs-dist/standard_fonts").replaceAll("\\", "/")}/`,
  });
  try {
    const syllabusPdf = await syllabusPdfTask.promise;
    const pages = await Promise.all(Array.from({ length: syllabusPdf.numPages }, (_, index) => syllabusPdf.getPage(index + 1)));
    const contents = await Promise.all(pages.map((pdfPage) => pdfPage.getTextContent()));
    const exported = contents.flatMap(({ items }) => items.map(({ str }) => str)).join(" ");
    assert.match((await syllabusPdf.getMetadata()).info.Title, /0625 Physics.*Syllabus.*2026–2028/);
    for (const heading of await currentEdition.locator(".syllabus-topic h3").allTextContents()) {
      assert.ok(exported.includes(heading), `PDF includes ${heading}`);
    }
  } finally {
    await syllabusPdfTask.destroy();
  }
  assert.equal(await newEdition.evaluate((details) => details.open), false);
  await newEdition.locator("summary").click();
  await newEdition.locator(".syllabus-topic p").first().waitFor();
  assert.equal(await syllabusPanel.locator('details[data-exam-years="2023–2025"]').count(), 0);
  assert.equal(await page.getByRole("tab", { name: "Textbooks" }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("heading", { name: textbook.title }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("heading", { name: syllabus.title }).count(), 0);
  assert.equal(await syllabusPanel.getByRole("link").count(), 0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await capture("subject-syllabus-desktop.png");
  await syllabusTabButton.press("End");
  assert.equal(await navigation.getByRole("tab", { name: "Analysis" }).getAttribute("aria-selected"), "true");
  await forumTabButton.click();
  assert.equal(await forumTabButton.getAttribute("aria-selected"), "true");
  const forumPanel = page.getByRole("tabpanel", { name: "Subject discussions" });
  const forumLink = forumPanel.getByRole("link", { name: subjectThread.title });
  await forumLink.waitFor();
  await capture("subject-discussions-desktop.png");
  await forumLink.click();
  await page.locator("#communityThreadDetail").getByText("Compare the direction of the field at A and B.").waitFor();
  assert.equal(await page.locator("#communitySyllabusCode").inputValue(), subject.code);

  await page.goto(`${base}/pages/subject.html?subject=9696&view=syllabus`);
  assert.equal(await page.getByRole("tab", { name: "Syllabus" }).getAttribute("aria-selected"), "true");
  await page.getByRole("heading", { name: "Exam years 2027–2029" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Exam years 2025–2026" }).count(), 0);
  await page.getByRole("heading", { name: "Additional A Level topics" }).waitFor();
  assert.equal(await practiceTab.count(), 1);

  await page.goto(`${base}/pages/subject.html?subject=0625&view=papers&paper=${pastPaper.slug}`);
  await practicePanel.getByRole("link", { name: /Motion practice/ }).waitFor();
  assert.equal(new URL(page.url()).searchParams.has("paper"), false);
  await page.getByRole("tab", { name: "Grade thresholds" }).click();
  const thresholdPanel = page.getByRole("tabpanel", { name: "Grade thresholds" });
  assert.equal(await thresholdPanel.locator("#subjectThresholdDirectory").evaluate((details) => details.open), true);
  assert.equal(await thresholdPanel.locator("#subjectThresholdYear").isVisible(), true);
  await thresholdPanel.getByRole("cell", { name: "35" }).waitFor();
  await thresholdPanel.getByRole("rowheader", { name: "21", exact: true }).waitFor();
  assert.equal(await thresholdPanel.getByRole("link").count(), 0);
  const thresholdYear = thresholdPanel.locator("#subjectThresholdYear");
  await thresholdYear.selectOption("2025");
  await thresholdPanel.getByText("No grade thresholds have been published here for this selection.").waitFor();
  assert.equal(await thresholdPanel.getByRole("cell", { name: "35" }).count(), 0);
  await thresholdYear.selectOption("2026");
  await thresholdPanel.getByRole("cell", { name: "35" }).waitFor();
  await capture("subject-thresholds-desktop.png");

  retired = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/pages/subject.html?subject=0625&view=papers&paper=${pastPaper.slug}`);
  assert.equal(await page.locator("#subjectReadiness, #subjectBuilder, [data-view=papers]").count(), 0);
  assert.equal(await page.getByRole("tab", { name: "Past papers" }).count(), 0);
  await practicePanel.getByRole("link", { name: /Motion practice/ }).waitFor();
  assert.equal(await page.locator("#subjectOriginalPractice").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Original practice and notes" }).count(), 0);
  const byod = page.getByRole("link", { name: "Study my document" });
  await byod.waitFor();
  const lookup = page.getByRole("button", { name: "China components" });
  assert.equal(await page.locator("#subjectByod + #openChinaComponentGuide").count(), 1);
  await lookup.waitFor();
  assert.equal((await byod.boundingBox()).y, (await lookup.boundingBox()).y);
  await assertNavigation();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await capture("subject-retired-mobile.png");
  await lookup.click();
  const lookupDialog = page.getByRole("dialog", { name: "China component quick lookup" });
  await lookupDialog.waitFor();
  assert.equal(await lookupDialog.getByLabel("Subject").count(), 0);
  assert.match(await lookupDialog.locator("#chinaComponentStatus").textContent(), /^0625 · Physics/);
  await lookupDialog.getByRole("row", { name: /Paper 2.*Extended.*22.*Multiple Choice/ }).waitFor();
  const tableFits = await lookupDialog.locator("#chinaComponentTableWrap")
    .evaluate((table) => table.scrollWidth <= table.clientWidth + 1);
  assert.equal(tableFits, true);
  const chinaDetails = lookupDialog.locator("#chinaComponentThresholds");
  assert.equal(await chinaDetails.evaluate((details) => details.open), true);
  assert.equal(await lookupDialog.getByRole("button", { name: "Grade threshold quick lookup" }).count(), 0);
  await capture("subject-china-components-mobile.png");
  const chinaThresholdSummary = lookupDialog.locator("#chinaComponentThresholds > summary");
  const raw = lookupDialog.getByRole("region", { name: "Individual components (raw marks)" });
  await raw.getByRole("cell", { name: "35" }).waitFor();
  assert.equal(await raw.getByRole("rowheader", { name: "21", exact: true }).count(), 0);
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
  assert.equal(await lookupDialog.getByRole("link").count(), 0);
  await chinaThresholdSummary.scrollIntoViewIfNeeded();
  await capture("subject-china-threshold-lookup-mobile.png");
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();

  await page.goto(base + "/pages/subject.html?subject=0654");
  await lookup.click();
  await weighted.getByRole("columnheader", { name: "A*A*", exact: true }).waitFor();
  await weighted.getByRole("columnheader", { name: "GG", exact: true }).waitFor();
  await weighted.getByRole("cell", { name: "176", exact: true }).waitFor();
  assert.match(await lookupDialog.locator("#chinaComponentStatus").textContent(), /^0654/);
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();

  await page.goto(base + "/pages/subject.html?subject=9702");
  await lookup.click();
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*37 \/ 38.*Advanced Practical Skills/ }).waitFor();
  await lookupDialog.getByText("No grade thresholds have been published here for this selection.").waitFor();
  assert.equal(await lookupDialog.getByRole("cell", { name: "145" }).count(), 0);
  const lookupYear = lookupDialog.getByLabel("Year");
  const unavailableThreshold = page.waitForResponse((response) => unavailableThresholdRequest(new URL(response.url())));
  await lookupYear.selectOption("2024");
  await lookupDialog.getByRole("row", { name: /Paper 3.*AS.*33 \/ 34.*Advanced Practical Skills/ }).waitFor();
  assert.equal((await unavailableThreshold).status(), 503);
  await lookupDialog.getByText("Grade thresholds could not be loaded.", { exact: false }).waitFor();
  const lookupSeries = lookupDialog.getByLabel("Series");
  await lookupSeries.selectOption("October/November");
  await lookupDialog.getByText("No grade thresholds have been published here for this selection.").waitFor();
  assert.equal(await lookupDialog.getByRole("link").count(), 0);
  await lookupYear.selectOption("2026");
  await lookupSeries.selectOption("May/June");
  await chinaThresholdSummary.click();
  assert.equal(await chinaDetails.evaluate((details) => details.open), false);
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();
  await lookupDialog.waitFor({ state: "hidden" });
  await lookup.click();
  assert.match(await lookupDialog.locator("#chinaComponentStatus").textContent(), /^9702/);
  assert.equal(await chinaDetails.evaluate((details) => details.open), true);
  assert.equal(physicsChinaRequests, 1);
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();
  await page.goto(base + "/pages/subject.html?subject=0625");
  await lookup.click();
  await lookupDialog.getByRole("button", { name: "Close component lookup" }).click();
  await page.locator("#subjectLanguage").click();
  await page.getByRole("heading", { name: "物理", level: 1 }).waitFor();
  assert.equal(await page.locator(".subject-components__route").textContent(),
    "核心路线考 Paper 1 和 3，扩展路线考 Paper 2 和 4。两条路线都须在 Paper 5 和 6 中选一卷。Paper 5 须在实验室监考下完成。");
  await page.getByRole("tabpanel", { name: "考试练习" }).getByRole("link", { name: /运动练习/ }).waitFor();
  assert.equal(await page.title(), "物理 · 学科中心");
  await page.getByRole("button", { name: "中国卷别快查" }).click();
  const chineseLookup = page.getByRole("dialog", { name: "中国卷别快查" });
  assert.equal(await chineseLookup.getByLabel("科目").count(), 0);
  assert.match(await chineseLookup.locator("#chinaComponentStatus").textContent(), /^0625 · 物理/);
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
    assert.equal(await practiceTab.getAttribute("aria-selected"), "true");
    assert.equal(await navigation.getByRole("tab", { name: "Notebook" }).count(), 1);
    assert.equal(await navigation.getByRole("tab", { name: "Analysis" }).count(), 1);
    await components.getByRole("heading", { level: 3 }).first().waitFor();
    assert.equal(await components.locator(".component-card").count(), igcsePaperCounts.get(code) || (code === "9618" ? 4 : 1));
    const route = components.locator(".subject-components__route");
    assert.equal(await route.count(), igcsePaperCounts.get(code) === 6 || code === "9618" ? 1 : 0);
    if (igcsePaperCounts.get(code) === 6) assert.equal(await route.textContent(), sciencePaperRoute);
    if (code === "9618") {
      assert.match(await route.textContent(), /AS Level candidates take Papers 1 and 2.*all four papers.*Paper 4 is a supervised programming exam/);
      assert.match(await components.locator(".component-card").last().textContent(), /P4 · Practical.*150 minutes · 75 marks.*Programming practical/);
      await capture("9618-exam-route-mobile.png");
    }
    if (practiceSubjects.has(code)) {
      await practicePanel.getByText("Practice by topic", { exact: true }).waitFor();
    } else {
      await practicePanel.getByText("No exam practice has been published for this subject yet.").waitFor();
      assert.equal(practiceRequests.has(code), false);
    }
    await assertNavigation();
    await syllabusTabButton.click();
    const syllabusTab = page.getByRole("tabpanel", { name: "Syllabus" });
    const firstEdition = syllabusTab.locator("details[data-exam-years]").first();
    await firstEdition.waitFor();
    assert.equal(await syllabusTab.locator("details[open]").count(), 1);
    await firstEdition.locator(".syllabus-topic p").first().waitFor();
    assert.equal(await practiceTab.getAttribute("aria-selected"), "false");
    assert.equal(await syllabusTab.getByRole("link").count(), 0);
    assert.equal(await page.getByRole("tab", { name: "Textbooks" }).count(), 0);
    await page.getByRole("tab", { name: "Grade thresholds" }).click();
    const thresholdTab = page.getByRole("tabpanel", { name: "Grade thresholds" });
    const directory = thresholdTab.locator("#subjectThresholdDirectory");
    assert.equal(await directory.evaluate((details) => details.open), true);
    await thresholdTab.getByText("No grade thresholds have been published here for this selection.").waitFor();
    assert.equal(await thresholdTab.getByRole("link").count(), 0);
    await page.getByRole("button", { name: "China components" }).click();
    const dialog = page.getByRole("dialog", { name: "China component quick lookup" });
    assert.equal(await dialog.getByLabel("Subject").count(), 0);
    assert.equal((await dialog.locator("#chinaComponentStatus").textContent()).slice(0, 4), code);
    await dialog.locator("#chinaComponentTableWrap tbody tr").first().waitFor();
    if (code === "9618") {
      const glass = await dialog.evaluate((element) => {
        const panel = getComputedStyle(element);
        return { filter: panel.backdropFilter, background: panel.backgroundColor, radius: panel.borderRadius };
      });
      assert.match(glass.filter, /blur\(/);
      assert.match(glass.background, /(?:0\.76\)|\s\/\s0\.76\))/);
      assert.ok(parseInt(glass.radius, 10) > 0);
      await capture("9618-china-glass-mobile.png");
    }
    assert.equal(await dialog.getByRole("link").count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log(`Homepage, ${subjectCodes.length} subject resource tabs and China component lookups, and competition browser checks passed (1360 and 390 px).`);
} finally {
  await browser?.close();
  server.close();
}
