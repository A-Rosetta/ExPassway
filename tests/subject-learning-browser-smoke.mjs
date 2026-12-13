import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";

const origin = "https://subject-learning.test";
const subjectCode = "0625";
const learner = { id: "learning-fixture", role: "student" };
const subject = { code: subjectCode, board: "CIE", qualification: "IGCSE", name: "Physics", nameZh: "物理" };
const mechanics = { en: "Mechanics topic paper", zh: "力学专题卷" };
const originalRoute = { topic: "mechanics-fixture" };
const original = {
  id: "author-fixture", subjectCode, topic: "Mechanics", paperTitle: mechanics,
  lastWrongAt: "2026-12-12T08:12:00Z", originalPractice: true, selfAssessed: true,
  stem: { en: "State how force affects acceleration.", zh: "说明力如何影响加速度。" },
  assessment: { earned: 1, total: 2 }, originalRoute,
};
const legacy = {
  id: "legacy-fixture", subjectCode, topic: "Waves", paper: "Legacy MCQ", wrongCount: 1,
  sourceRetired: true, stem: "Hidden legacy question", answerText: "Hidden legacy answer", starred: true,
};
const mockAttempt = {
  status: "submitted", originalPractice: true, selfAssessed: true, paperTitle: mechanics,
  submittedAt: "2026-12-12T08:12:00Z", result: { correct: 9, total: 14, accuracy: 64.3 }, originalRoute,
};
const bundle = await build({ entryPoints: ["scripts/subject.js"], format: "iife", bundle: true, write: false });
const types = new Map([[".html", "text/html"], [".js", "text/javascript"], [".css", "text/css"], [".svg", "image/svg+xml"]]);
const screenshots = process.env.EXPASSWAY_SUBJECT_LEARNING_SCREENSHOTS === "1";

const browser = await chromium.launch();
try {
  for (const width of [390, 1360]) {
    const context = await browser.newContext({ viewport: { width, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    const reads = [];
    let records = [original, legacy];
    let failHistory = false;
    let patches = 0;
    page.on("pageerror", (error) => errors.push(error.stack || error.message));
    await context.addInitScript(() => {
      localStorage.setItem("alevel.authToken", "fixture-session");
      localStorage.setItem("alevel.language", "en");
      localStorage.setItem("alevel.userId", "stale-local-account");
    });
    await context.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
    await context.route(`${origin}/**`, async (route) => {
      const request = route.request();
      const { pathname, searchParams } = new URL(request.url());
      if (!pathname.startsWith("/api/")) {
        if (pathname === "/scripts/subject.bundle.js") {
          await route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles[0].text });
          return;
        }
        try {
          const body = await readFile(new URL(`..${pathname}`, import.meta.url));
          await route.fulfill({ contentType: types.get(extname(pathname)) || "application/octet-stream", body });
        } catch {
          await route.fulfill({ status: 404, body: "" });
        }
        return;
      }
      let data = {};
      const owner = `/api/users/${learner.id}`;
      if (pathname === "/api/auth/me") data = learner;
      else if (pathname.endsWith("/overview")) data = { subject: { ...subject, code: pathname.split("/").at(-2) }, resources: [], questions: [] };
      else if (pathname === "/api/meta/cambridge-transition") data = { legacyPapersAvailable: false };
      else if (pathname === "/api/discussions") data = [];
      else if (pathname === "/api/original-practice/0625") data = {
        subject: { ...subject, name: { en: "Physics", zh: "物理" }, examYears: [2026, 2027, 2028] },
        available: true, topics: [{ ...originalRoute, id: originalRoute.topic, sectionCode: "1", title: mechanics, note: null, questions: [] }],
      };
      else if (pathname === `${owner}/notebook` || pathname === `${owner}/practices`) {
        assert.equal(request.headers().authorization, "Bearer fixture-session");
        const code = searchParams.get("subjectCode");
        reads.push([pathname.split("/").at(-1), code]);
        if (failHistory) { await route.fulfill({ status: 503, json: { ok: false } }); return; }
        data = code === subjectCode ? (pathname.endsWith("/notebook") ? records : [mockAttempt]) : [];
      }
      else if (pathname === `${owner}/notebook/${legacy.id}` && request.method() === "PATCH") {
        assert.equal(request.headers().authorization, "Bearer fixture-session");
        const patch = request.postDataJSON();
        records = records.map((entry) => entry.id === legacy.id ? { ...entry, ...patch } : entry);
        patches += 1;
        data = records.find((entry) => entry.id === legacy.id);
      }
      await route.fulfill({ json: { ok: true, data } });
    });

    await page.goto(`${origin}/pages/subject.html?subject=${subjectCode}&view=analysis`);
    assert.match(await page.title(), /Physics/);
    const analysis = page.locator("#analysisView");
    const notebook = page.locator("#notebookView");
    await analysis.getByText(/9\/14.*includes self-marking/).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("view"), "analysis");
    assert.equal(await page.getByRole("tab", { name: "Analysis" }).getAttribute("aria-selected"), "true");
    assert.equal(await analysis.getByRole("button", { name: "Notebook", exact: true }).count(), 0);
    assert(await analysis.getByText("Topics to review first").isVisible());
    if (screenshots) await page.screenshot({ path: join(tmpdir(), `expassway-subject-analysis-${width}.png`) });
    await page.evaluate(() => { window.learningPageMarker = true; });
    await analysis.getByRole("button", { name: "Review Mechanics" }).click();
    await notebook.getByText("Mechanics topic paper").waitFor();
    assert.equal(await notebook.getByRole("combobox", { name: "Topic" }).inputValue(), "Mechanics");
    assert.equal(await notebook.getByRole("button", { name: "Analysis", exact: true }).count(), 0);
    assert.equal(await notebook.locator("details").count(), 1);
    const checkbox = await notebook.getByRole("checkbox", { name: "Hide Mastered" }).boundingBox();
    assert(checkbox && checkbox.height <= 20 && Math.abs(checkbox.height - checkbox.width) <= 1);
    await notebook.locator("summary").click();
    await notebook.getByText("You awarded 1/2 marks", { exact: false }).waitFor();
    if (screenshots) await page.screenshot({ path: join(tmpdir(), `expassway-subject-notebook-${width}.png`) });
    await notebook.getByRole("button", { name: "Open this practice" }).click();
    await page.waitForURL((url) => url.pathname === "/pages/subject.html" && url.searchParams.get("view") === "practice" && url.searchParams.get("topic") === originalRoute.topic);
    assert(await page.evaluate(() => window.learningPageMarker));

    await page.getByRole("tab", { name: "Notebook" }).click();
    await notebook.getByRole("combobox", { name: "Topic" }).selectOption("Waves");
    await notebook.locator("summary").click();
    assert.equal(await notebook.getByText("Hidden legacy question").count(), 0);
    assert.equal(await notebook.getByText("Hidden legacy answer").count(), 0);
    await notebook.getByRole("button", { name: "Mark Mastered" }).click();
    await notebook.getByRole("button", { name: "Unmark" }).waitFor();
    assert.equal(patches, 1);
    await notebook.getByRole("checkbox", { name: "Hide Mastered" }).check();
    await notebook.getByText("No mistakes match these filters.").waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert(reads.some(([kind, code]) => kind === "practices" && code === subjectCode));
    assert(reads.every(([, code]) => code === subjectCode));

    failHistory = true;
    await page.goto(`${origin}/pages/subject.html?subject=9702&view=notebook`);
    await notebook.getByText(/records are temporarily unavailable/).waitFor();
    failHistory = false;
    await notebook.getByRole("button", { name: "Retry" }).click();
    await notebook.getByText(/No mistakes recorded for this subject yet/).waitFor();
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("Subject Notebook and Analysis stay on the subject page with scoped data, topic filters, feedback, and working practice and mastering controls (390px and 1360px).");
} finally {
  await browser.close();
}
