import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright";
import { PHYSICS_MOCK_COMPONENTS, PHYSICS_TOPIC_GROUPS } from "../shared/physics-0625-blueprint.js";
import { COMPUTING_MOCK_COMPONENTS } from "../shared/original-practice-blueprint.js";

const root = new URL("../", import.meta.url);
const entry = "https://physics-course.test/pages/original-practice.html?subject=0625";
const subjectEntry = "https://physics-course.test/pages/subject.html?subject=0625";
const bankUrl = "/api/original-practice/0625";
const copy = (text) => ({ en: text, zh: text });
const subject = { code: "0625", qualification: "IGCSE", name: copy("Physics"), examYears: [2026, 2027, 2028] };
const computerScience = { code: "9618", qualification: "AS & A Level", name: copy("Computer Science"), examYears: [2027, 2028, 2029] };
const mockPapers = Object.values(PHYSICS_MOCK_COMPONENTS).map((paper) => ({
  ...paper, id: `test-paper-${paper.number}`, questionCount: paper.type === "mcq" ? 40 : 4,
}));
const secondMock = mockPapers.map((paper) => ({ ...paper, set: 2, id: `test-second-${paper.number}` }));
const thirdMock = mockPapers.map((paper) => ({ ...paper, set: 3, id: `test-third-${paper.number}` }));
const createMcq = (id, stem) => ({ id, type: "mcq", marks: 1, stem: copy(stem), options: ["One", "Two", "Three", "Four"] });
const legacyTopics = PHYSICS_TOPIC_GROUPS.map(({ code, title }) => ({
  id: `topic-${code}`, sectionCode: `${code}.1`, title, note: null,
  questions: [{ ...createMcq(`topic-question-${code}`, `Practice in topic ${code}`), correctIndex: 0, explanation: copy("Explanation") }],
}));
const note = {
  concept: { en: "Apply the concept.", zh: "选择适用的物理公式，并判断测量数据是否支持结论。" },
  example: { en: "Calculate an example.", zh: "物体从静止加速，四秒后速度达到每秒八米。" },
  pitfall: { en: "Check the units.", zh: "计算前检查并统一所有单位。" },
};
const createWritten = (id, stem, graph = false) => ({ id, type: "structured", stem: copy(stem), parts: [{
  id: "a", prompt: copy("Explain the measurement."), answer: copy("Worked answer for this topic."), criteria: [copy("Award the stated mark.")], graph,
}] });
const computerQuestion = {
  id: "computer-topic-written", type: "structured", stem: copy("Write a query to read the title field."), parts: [{
    id: "a", prompt: copy("Use the Books table."), language: "sql", answer: copy("SELECT Title FROM Books;"),
    criteria: [copy("Selects Title."), copy("Reads from Books.")],
  }],
};
const programStarter = "def count_items(values):\n    pass";
const programAnswer = "def count_items(values):\n    return len(values)";
const programQuestion = {
  id: "programming-question", type: "structured", stem: copy("Complete the function using Python."),
  code: { en: programStarter, zh: "# 编写函数\n" + programStarter },
  parts: [{ id: "a", prompt: copy("Return the number of entries."), answer: copy(programAnswer),
    language: "python", criteria: [copy("Returns the correct count.")] }],
};
const computerTopicPapers = [
  { id: "databases", sectionCode: "8", title: copy("Databases topic paper"), paperType: "theory", note, questions: [computerQuestion] },
  { id: "programming", sectionCode: "20", title: copy("Programming practice paper"), paperType: "practical", note, questions: [programQuestion] },
];
const computerMockPapers = [1, 2, 3].flatMap((set) => Object.values(COMPUTING_MOCK_COMPONENTS).map((paper) => ({
  ...paper, set, id: `computing-mock-${set}-${paper.number}`, questionCount: 1,
})));
let useComputerPapers = false;
const topics = [
  ...legacyTopics,
  { id: "topic-theory", sectionCode: "1", title: copy("Mechanics topic paper"), note, paperType: "theory", questions: [
    ...Array.from({ length: 40 }, (_, index) => ({ ...createMcq(`paper-topic-mcq-${index}`, `Topical multiple choice ${index + 1}.`), correctIndex: 0, explanation: copy("Topic MCQ explanation.") })),
    ...Array.from({ length: 5 }, (_, index) => createWritten(`paper-topic-written-${index}`, `Topical structured question ${index + 1}.`)),
  ] },
  { id: "topic-practical", sectionCode: "7", title: copy("Experimental skills paper"), note, paperType: "practical", questions:
    Array.from({ length: 5 }, (_, index) => createWritten(`paper-practical-${index}`, `Topical practical question ${index + 1}.`, index === 0)) },
];
const mcq = {
  ...mockPapers[0], questions: Array.from({ length: 40 }, (_, index) => createMcq(`mock-mcq-${index + 1}`, `Question ${index + 1} for the MCQ fixture.`)),
};
const practical = {
  ...mockPapers[5], instructions: "Show your working.",
  questions: [11, 11, 12, 6].map((marks, index) => ({
    id: `mock-structured-${index + 1}`, type: "structured", marks,
    stem: copy(`Question ${index + 1} for the practical fixture.`),
    ...(index === 0 && {
      table: { headers: ["Time / s", "Temperature / °C"], headersZh: ["时间 / s", "温度 / °C"], rows: [["15", "57"], ["30", "48"]] },
      figure: {
        alt: copy("Liquid inside a measuring cylinder."),
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 180" width="260" height="180"><path d="M100 20V145H160V20M100 78H160M108 98h10m-10 15h10m-10 15h10M80 150h100" fill="none" stroke="black" stroke-width="2"/></svg>',
      },
    }),
    parts: [
      { id: "a", prompt: copy(index === 0 ? "Plot temperature against time." : "Explain the result."), marks: index === 1 ? 2 : marks, graph: index === 0 },
      ...(index === 1 ? [{ id: "b", prompt: copy("Plot a second set of measurements."), marks: 9, graph: true }] : []),
    ],
  })),
};
const practicalMarking = practical.questions.map(({ id, parts }) => ({ id, parts: parts.map((part) => ({
  id: part.id, answer: copy("Worked answer for the practical fixture."),
  criteria: Array.from({ length: part.marks }, (_, index) => copy(`Award mark ${index + 1} for this point.`)),
})) }));
const mcqMarking = mcq.questions.map(({ id }) => ({ id, correctIndex: 0, explanation: copy("Worked MCQ explanation.") }));
const csp = (await readFile(new URL("_headers", root), "utf8")).match(/^\s*Content-Security-Policy:\s*(.+)$/m)[1].trim();
const bundles = await build({
  entryPoints: {
    "original-practice.bundle": fileURLToPath(new URL("scripts/original-practice.js", root)),
    "subject.bundle": fileURLToPath(new URL("scripts/subject.js", root)),
  },
  bundle: true, outdir: "mock-served-scripts", format: "iife", platform: "browser", target: "es2022", write: false,
});
const scripts = new Map(bundles.outputFiles.map((file) => [`/scripts/${file.path.split(/[\\/]/).at(-1)}`, file.text]));
const mime = { html: "text/html", css: "text/css", js: "text/javascript", svg: "image/svg+xml" };
const browser = await chromium.launch({ headless: true });
const errors = [];
const submissions = [];
const answerRequests = [];
const aiRequests = [];
const paperGradeRequests = [];
const storedAttempts = new Map();
let aiGate;
let nextAiFailure;
let bankRequests = 0;
let failNextMarking = false;

async function readPdf(bytes) {
  const loading = getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: fileURLToPath(new URL("node_modules/pdfjs-dist/standard_fonts/", root)).replaceAll("\\", "/"),
  });
  try {
    const pdf = await loading.promise;
    const operators = [];
    let text = "";
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      operators.push(...(await page.getOperatorList()).fnArray);
      const { items } = await page.getTextContent();
      text += items.map((item) => "str" in item ? item.str : "").join(" ") + "\n";
    }
    return { text: text.replace(/\s+/g, " ").trim(), operators };
  } finally {
    await loading.destroy();
  }
}

try {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 900 } });
  async function fixtureRoute(route) {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(entry).origin) return route.fulfill({ status: 200, body: "" });
    const path = url.pathname;
    const respond = (data) => route.fulfill({ json: { data } });
    const attemptPath = /^\/api\/original-practice\/(\d{4})\/attempts\/(\S+)$/.exec(path);
    if (attemptPath) {
      const token = route.request().headers().authorization;
      const key = `${token}/${attemptPath[1]}/${attemptPath[2]}`;
      const current = storedAttempts.get(key) || { revision: 0, attempt: null, previous: null };
      if (route.request().method() === "GET") return respond(current);
      const { revision, attempt, previous } = route.request().postDataJSON();
      if (revision !== current.revision) return route.fulfill({ status: 409, json: { error: { details: current } } });
      const saved = { revision: revision + 1, attempt, previous };
      storedAttempts.set(key, saved);
      return respond(saved);
    }
    const paperGradePath = /^\/api\/original-practice\/(\d{4})\/ai\/grade-paper$/.exec(path);
    if (paperGradePath) {
      assert.equal(route.request().method(), "POST");
      assert.equal(route.request().headers().authorization, "Bearer practice-fixture");
      const body = route.request().postDataJSON();
      paperGradeRequests.push({ code: paperGradePath[1], ...body });
      if (aiGate) await aiGate;
      const scores = {
        "test-paper-1": { earnedMarks: 1, maxMarks: 40, excludedMarks: 0 },
        "test-paper-6": { earnedMarks: 1, maxMarks: 20, excludedMarks: 20 },
        "topic-theory": { earnedMarks: 2, maxMarks: 45, excludedMarks: 0 },
        "topic-1": { earnedMarks: 2, maxMarks: 3, excludedMarks: 0 },
        "computing-mock-2-4": { earnedMarks: 1, maxMarks: 1, excludedMarks: 0 },
      };
      const score = scores[body.paperId];
      assert.ok(score);
      const itemKeys = Object.keys(body.fields);
      return respond({
        ...score,
        paperMarks: score.maxMarks + score.excludedMarks,
        items: itemKeys.map((key) => {
          const [questionId, partId] = key.split("/");
          return { questionId, partId, status: "graded", earnedMarks: 1, maxMarks: partId ? 2 : 1, feedback: "Check the method." };
        }),
      });
    }
    const aiPath = /^\/api\/original-practice\/(\d{4})\/ai\/(hint|grade)$/.exec(path);
    if (aiPath) {
      assert.equal(route.request().method(), "POST");
      assert.equal(route.request().headers().authorization, "Bearer practice-fixture");
      const [, code, action] = aiPath;
      const body = route.request().postDataJSON();
      aiRequests.push({ code, action, ...body });
      if (aiGate) await aiGate;
      if (nextAiFailure) {
        const status = nextAiFailure;
        nextAiFailure = undefined;
        return route.fulfill({ status, headers: status === 429 ? { "Retry-After": "13" } : {}, json: { error: {} } });
      }
      if (action === "hint") return respond({ hint: "Think about the relationship required by the question." });
      return respond({
        earnedMarks: 1, maxMarks: 2, feedback: "Good first step. Explain your choice.",
        parts: [{ partId: "a", earnedMarks: 1, maxMarks: 2, feedback: "Correct first point." }],
      });
    }
    if (path === bankUrl) {
      bankRequests++;
      return respond({ subject, mockPapers: [...mockPapers, ...secondMock, ...thirdMock], topics, status: "published" });
    }
    if (path === "/api/original-practice/9618") return respond({
      subject: computerScience,
      topics: useComputerPapers ? computerTopicPapers : [{ ...legacyTopics[0], note, questions: [...legacyTopics[0].questions, computerQuestion] }],
      mockPapers: useComputerPapers ? computerMockPapers : [],
      status: "published",
    });
    if (path === "/api/auth/me") return respond({
      id: route.request().headers().authorization === "Bearer different-fixture" ? "different-learner" : "learner", role: "student",
    });
    if (path === "/api/meta/cambridge-transition") return respond({ legacyPapersAvailable: false });
    if (path === "/api/discussions") return respond([]);
    if (path === "/api/chat/conversations") return respond([]);
    if (path === "/api/byod/status") return respond({ previewAvailable: false });
    if (path === "/api/catalog/subjects/0625/overview") return respond({
      subject: { ...subject, board: "CIE", name: "Physics", nameZh: "物理" },
      components: [], resources: [], papers: [], questions: [], readiness: {},
    });
    if (path === "/api/catalog/subjects/9618/overview") return respond({
      subject: { ...computerScience, board: "CIE", name: "Computer Science", nameZh: "计算机科学" },
      components: [], resources: [], papers: [], questions: [], readiness: {},
    });
    const computerMock = /^\/api\/original-practice\/9618\/mocks\/([1-4])(?:\/(answers|submit))?$/.exec(path);
    if (computerMock) {
      const [, number, action] = computerMock;
      const set = Number(url.searchParams.get("set") || 1);
      const metadata = computerMockPapers.find((paper) => paper.set === set && paper.number === Number(number));
      const question = number === "4" ? programQuestion : computerQuestion;
      const marking = [{ id: question.id, parts: question.parts }];
      if (action === "answers") return respond({ marking });
      if (action === "submit") {
        assert.equal(route.request().method(), "POST");
        assert.deepEqual(route.request().postDataJSON(), { choices: [] });
        return respond({ mode: "self-assessment", marking });
      }
      const parts = question.parts.map(({ id, prompt, language, criteria }) => ({ id, prompt, language, marks: criteria.length }));
      return respond({ ...metadata, questions: [{ id: question.id, type: question.type, stem: question.stem,
        ...(question.code && { code: question.code }), marks: parts[0].marks, parts }] });
    }
    const mockNumber = /^\/api\/original-practice\/0625\/mocks\/([1-6])$/.exec(path)?.[1];
    if (mockNumber) {
      const index = Number(mockNumber) - 1;
      const metadata = url.searchParams.get("set") === "2" ? secondMock[index] : mockPapers[index];
      return respond({ ...(index < 2 ? mcq : practical), ...metadata });
    }
    if (path.endsWith("/answers")) {
      assert.equal(route.request().method(), "GET");
      assert.equal(route.request().postData(), null);
      answerRequests.push(path + url.search);
      if (failNextMarking) {
        failNextMarking = false;
        return route.fulfill({ json: { data: {} } });
      }
      return respond({ marking: /\/mocks\/[3-6]\/answers$/.test(path) ? practicalMarking : mcqMarking });
    }
    if (path.endsWith("/submit")) {
      const { choices } = route.request().postDataJSON();
      submissions.push({ path, choices, ...(url.searchParams.has("set") ? { set: url.searchParams.get("set") } : {}) });
      if (path === `${bankUrl}/mocks/6/submit`) return respond({ mode: "self-assessment", marking: practicalMarking });
      const results = mcqMarking.map((item, index) => ({ ...item, earned: choices[index] === item.correctIndex ? 1 : 0 }));
      return respond({ mode: "automatic", score: results.reduce((sum, item) => sum + item.earned, 0), marking: results });
    }
    if (scripts.has(path)) return route.fulfill({ contentType: mime.js, body: scripts.get(path) });
    if (path === "/scripts/china-component-guide.bundle.js") return route.fulfill({ contentType: mime.js, body: "" });
    if (!/^\/(pages|scripts|assets)\/[\w.-]+\.(html|css|js|svg)$/.test(path)) return route.fulfill({ status: 404 });
    return route.fulfill({ headers: { "Content-Security-Policy": csp }, contentType: mime[path.split(".").at(-1)],
      body: await readFile(new URL(path.slice(1), root)) });
  }
  await context.route("**/*", fixtureRoute);
  const page = await context.newPage();
  await page.clock.install();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${message.text()} ${message.location().url}`);
  });
  async function capture(name) {
    const directory = process.env.EXPASSWAY_QA_SCREENSHOTS;
    if (!directory) return;
    await mkdir(directory, { recursive: true });
    const viewport = page.viewportSize();
    const contentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    if (contentHeight > viewport.height) await page.setViewportSize({ width: viewport.width, height: contentHeight });
    try {
      await page.screenshot({ path: join(directory, name) });
    } finally {
      await page.setViewportSize(viewport);
    }
  }
  const openCourse = async () => {
    await page.goto(entry);
    await page.getByRole("region", { name: "Mock papers", exact: true }).waitFor();
    assert.match(await page.title(), /Physics.*Exam practice/);
    assert.equal(await page.locator("#originalMockPapers .mock-paper-grid a").count(), 18);
    assert.equal(await page.getByText("Full mock papers", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Practice by topic" }).getAttribute("aria-expanded"), "true");
  };
  const start = () => page.getByRole("button", { name: "Start timed paper" }).click();
  const submit = () => page.getByRole("button", { name: "Submit paper" }).first().click();
  const candidateLabel = "Save question PDF";
  const answerLabel = "Save answers PDF";
  const save = async (label, filename, visibleText = label) => {
    const control = page.getByRole("button", { name: label, exact: true });
    assert.equal(await control.textContent(), visibleText);
    const [download] = await Promise.all([page.waitForEvent("download"), control.click()]);
    assert.equal(download.suggestedFilename(), filename);
    return readPdf(await readFile(await download.path()));
  };
  const answersControl = page.getByRole("button", { name: answerLabel, exact: true });
  const questionsControl = page.getByRole("button", { name: candidateLabel, exact: true });
  const notesLabel = "Save revision notes PDF";
  const marking = page.locator(".mock-marking-preview");
  const viewMarking = marking.getByText("View marking", { exact: true });
  async function checkDownloadPair() {
    assert.equal(await answersControl.isEnabled(), true);
    assert.equal(await questionsControl.isEnabled(), true);
    const questionBackground = await questionsControl.evaluate((button) => getComputedStyle(button).backgroundColor);
    const answerBackground = await answersControl.evaluate((button) => getComputedStyle(button).backgroundColor);
    assert.equal(questionBackground, answerBackground, "Question and answer downloads use the same glass treatment.");
    const questionBounds = await questionsControl.boundingBox();
    const answerBounds = await answersControl.boundingBox();
    assert.ok(answerBounds.x >= questionBounds.x + questionBounds.width, "The answer PDF is right of the question PDF.");
    assert.ok(Math.abs(answerBounds.y - questionBounds.y) <= 1, "The PDF buttons share a row.");
  }

  await openCourse();
  assert.equal(await page.locator("#originalMockPapers").getByText("Paper 5 requires a supervised laboratory.", { exact: false }).isVisible(), true);
  await capture("practice-index-pdfs-desktop.png");
  const allQuestions = await save("All practice questions PDF", "expassway-exam-practice-0625.pdf");
  assert.match(allQuestions.text, /Topical multiple choice 40\./);
  assert.match(allQuestions.text, /Topical practical question 5\./);
  assert.doesNotMatch(allQuestions.text, /Worked answer|Question 1 for the MCQ fixture/);
  const allAnswers = await save("All practice answers PDF", "expassway-exam-practice-0625-answers.pdf");
  assert.match(allAnswers.text, /46\. A\. One/);
  assert.match(allAnswers.text, /Award the stated mark\./);
  assert.doesNotMatch(allAnswers.text, /Worked MCQ explanation/);
  const allNotes = await save("All revision notes PDF", "expassway-exam-practice-0625-revision-notes.pdf");
  assert.match(allNotes.text, /Mechanics topic paper/);
  assert.match(allNotes.text, /Experimental skills paper/);
  assert.match(allNotes.text, /Revision notes Apply the concept\./);
  assert.match(allNotes.text, /Worked example Calculate an example\./);
  assert.match(allNotes.text, /Watch for Check the units\./);
  assert.doesNotMatch(allNotes.text, /Worked answer|Topical multiple choice/);
  const topicToggle = page.getByRole("button", { name: "Practice by topic", exact: true });
  await topicToggle.click();
  assert.equal(await topicToggle.getAttribute("aria-expanded"), "false");
  assert.equal(await page.getByRole("button", { name: "All revision notes PDF" }).isVisible(), true);
  await topicToggle.click();
  await page.getByRole("link", { name: /1\. Motion, forces and energy/ }).click();
  assert.equal(await page.locator("#syllabus-1").getAttribute("open"), "");
  await page.getByRole("link", { name: /Paper 1 ·/ }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await checkDownloadPair();
  await page.evaluate(() => localStorage.setItem("alevel.authToken", "practice-fixture"));
  await page.reload();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await page.evaluate(() => localStorage.removeItem("alevel.authToken"));
  assert.equal(await page.getByRole("button", { name: "AI hint" }).count(), 0, "Timed questions and their AI controls are hidden before start.");
  const startToolbar = page.locator(".mock-toolbar").first();
  assert.equal(await startToolbar.evaluate((el) => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
  await capture("mock-standalone-before-start.png");
  assert.equal(answerRequests.length, 0, "Loading a mock does not prefetch its marking.");
  assert.equal(await marking.getAttribute("open"), null);
  await viewMarking.focus();
  await viewMarking.press("Enter");
  await marking.getByText("Correct answer · A. One", { exact: true }).last().waitFor();
  assert.equal(await marking.getByText("Worked MCQ explanation.", { exact: true }).count(), 40);
  assert.equal(await page.locator(".mock-marking:visible").count(), 0);
  await viewMarking.click();
  assert.equal(await marking.getAttribute("open"), null);
  const unstartedAnswers = await save(answerLabel, "expassway-exam-practice-0625-mock-1-paper-1-answers.pdf");
  assert.match(unstartedAnswers.text, /40\. A\. One/);
  assert.match(unstartedAnswers.text, /Worked MCQ explanation\./);
  assert.deepEqual(answerRequests, [`${bankUrl}/mocks/1/answers`]);
  assert.equal(submissions.length, 0);
  assert.equal(await page.getByRole("button", { name: "Start timed paper" }).isVisible(), true);
  assert.equal(await page.locator("#mockClock").isVisible(), false);
  const blankMcq = await save(candidateLabel, "expassway-exam-practice-0625-mock-1-paper-1-questions.pdf");
  assert.match(blankMcq.text, /45 min/);
  assert.match(blankMcq.text, /Question 40 for the MCQ fixture\./);
  assert.doesNotMatch(blankMcq.text, /Worked MCQ explanation/);
  assert.equal(await page.locator(".mock-questions").isVisible(), false);
  await page.emulateMedia({ media: "print" });
  await page.locator("#mock-q40").waitFor();
  assert.equal(await page.locator(".mock-toolbar").first().isVisible(), false);
  assert.equal(await page.locator("#mock-q1 input").first().isVisible(), false);
  await page.emulateMedia({ media: "screen" });
  await start();
  const unauthenticatedHint = page.locator("#mock-q1").getByRole("button", { name: "AI hint" });
  await unauthenticatedHint.click();
  await page.locator("#mock-q1").getByRole("link", { name: "Sign in to use AI feedback." }).waitFor();
  assert.equal(aiRequests.length, 0);
  await page.evaluate(() => localStorage.setItem("alevel.authToken", "practice-fixture"));
  await unauthenticatedHint.click();
  await page.locator("#mock-q1").getByText("Think about the relationship required by the question.").waitFor();
  assert.deepEqual(aiRequests.at(-1), {
    code: "0625", action: "hint", questionId: "mock-mcq-1", language: "en", mock: 1, set: 1,
  });
  assert.equal(await page.locator("#mock-q1").getByRole("button", { name: "AI grading" }).count(), 0);
  assert.equal(await answersControl.isEnabled(), true);
  assert.equal(await startToolbar.evaluate((el) => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
  assert.equal(await startToolbar.locator("#mockClock").evaluate((el) => getComputedStyle(el).backdropFilter), "blur(14px)");
  assert.match(await page.locator("#mockClock").textContent(), /^(45:00|44:5\d)$/);
  await page.clock.fastForward(8_000);
  const beforeBackground = await page.locator("#mockClock").textContent();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.locator(".mock-save-panel").waitFor({ state: "hidden" });
  await page.clock.fastForward(46 * 60_000);
  assert.equal(await page.locator("#mockClock").textContent(), beforeBackground);
  assert.equal(submissions.length, 0, "Background browser time does not cause a submission.");
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(4_000);
  assert.notEqual(await page.locator("#mockClock").textContent(), beforeBackground);
  const beforePageHide = await page.locator("#mockClock").textContent();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await page.locator(".mock-save-panel").waitFor({ state: "hidden" });
  await page.clock.fastForward(60_000);
  assert.equal(await page.locator("#mockClock").textContent(), beforePageHide);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  assert.equal(await page.locator(".mock-question").count(), 40);
  assert.equal(await page.getByRole("radio").count(), 160);
  await page.locator("#mock-q40").scrollIntoViewIfNeeded();
  const toolbar = await page.locator(".mock-toolbar").first().boundingBox();
  const navigation = await page.locator(".practice-topbar").boundingBox();
  assert.ok(toolbar.y >= 0 && toolbar.y <= 1 && navigation.y + navigation.height <= 0, "The timer remains at the top of the viewport while answering.");
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).check();
  await page.locator("#mock-q2").getByRole("radio", { name: "B. Two" }).check();
  await viewMarking.click();
  await marking.getByText("Worked MCQ explanation.", { exact: true }).first().waitFor();
  assert.equal(await page.locator(".mock-marking:visible").count(), 0);
  const activeAnswers = await save(answerLabel, "expassway-exam-practice-0625-mock-1-paper-1-answers.pdf");
  assert.match(activeAnswers.text, /Worked MCQ explanation\./);
  assert.equal(submissions.length, 0);
  assert.equal(await page.locator("#mock-q2").getByRole("radio", { name: "B. Two" }).isChecked(), true);
  await page.locator(".mock-save-panel").waitFor({ state: "hidden" });
  const beforeReloadTimer = await page.locator("#mockClock").textContent();
  await page.reload();
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).waitFor();
  assert.equal(await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).isChecked(), true);
  assert.match(await page.locator("#mockClock").textContent(), /^44:[0-5]\d$/);
  assert.ok((await page.locator("#mockClock").textContent()) <= beforeReloadTimer);
  const paperGrade = page.getByRole("button", { name: "AI grade this paper" });
  assert.equal(await paperGrade.count(), 0);
  await submit();
  await page.getByText("Score 1 / 40", { exact: true }).waitFor();
  assert.deepEqual(submissions[0].choices, [0, 1, ...Array(38).fill(null)]);
  assert.equal(await page.locator(".mock-marking:visible").count(), 40);
  const afterSubmitToolbar = page.locator(".mock-toolbar").first();
  const toolbarButtons = await afterSubmitToolbar.locator("button:visible, a:visible, #mockClock:visible").allTextContents();
  assert.deepEqual(toolbarButtons, ["AI grade this paper", "All papers and topics", "Start a new attempt", "Submitted"]);
  assert.equal(await paperGrade.evaluate((button) => button.classList.contains("btn-primary")), true);
  const gradeAction = await paperGrade.boundingBox();
  const backAction = await afterSubmitToolbar.getByRole("link", { name: "All papers and topics" }).boundingBox();
  const retakeAction = await afterSubmitToolbar.getByRole("button", { name: "Start a new attempt" }).boundingBox();
  const submittedAction = await afterSubmitToolbar.locator("#mockClock").boundingBox();
  const submittedToolbar = await afterSubmitToolbar.boundingBox();
  assert.ok(Math.abs(gradeAction.x + gradeAction.width + 8 - backAction.x) < 1);
  assert.ok(retakeAction.x > backAction.x + backAction.width && submittedAction.x > retakeAction.x);
  assert.ok(Math.abs(submittedToolbar.x + submittedToolbar.width - submittedAction.x - submittedAction.width) < 1);
  const paperGradeCount = paperGradeRequests.length;
  await paperGrade.click();
  await page.getByText("AI grading score 1 / 40", { exact: true }).waitFor();
  assert.equal(paperGradeRequests.length, paperGradeCount + 1, "Exactly one request grades the whole paper.");
  assert.deepEqual(paperGradeRequests.at(-1), {
    code: "0625", paperId: "test-paper-1", language: "en", fields: { "mock-mcq-1": 0, "mock-mcq-2": 1 },
  });
  const scoreRegion = page.locator(".mock-score-row");
  const manualScore = await scoreRegion.getByText("Score 1 / 40", { exact: true }).boundingBox();
  const aiScore = await scoreRegion.getByText("AI grading score 1 / 40", { exact: true }).boundingBox();
  assert.ok(aiScore.x > manualScore.x && aiScore.y === manualScore.y);
  await page.getByText("View AI feedback", { exact: true }).click();
  assert.equal(await page.getByText("Check the method.", { exact: true }).first().isVisible(), true);
  assert.equal(await answersControl.isEnabled(), true);
  const markedMcq = await save(answerLabel, "expassway-exam-practice-0625-mock-1-paper-1-answers.pdf");
  assert.match(markedMcq.text, /40\. A\. One/);
  assert.match(markedMcq.text, /Worked MCQ explanation\./);
  assert.doesNotMatch(markedMcq.text, /Question 40 for the MCQ fixture/);
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".mock-marking").first().isVisible(), false);
  assert.equal(await page.locator("#mock-q1 .practice-choice-option").first().evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");

  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 390, height: 844 });
  await openCourse();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByRole("link", { name: /Paper 6 ·/ }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await checkDownloadPair();
  failNextMarking = true;
  await viewMarking.click();
  await marking.getByText("Could not load marking.", { exact: true }).waitFor();
  await marking.getByRole("button", { name: "Retry loading marking" }).click();
  await marking.getByText("Award mark 12 for this point.", { exact: true }).waitFor();
  assert.equal(await viewMarking.evaluate((summary) => summary === document.activeElement), true);
  assert.equal(await marking.getByText("Worked answer for the practical fixture.", { exact: true }).count(), 5);
  assert.equal(await marking.getByRole("checkbox").count(), 0, "The marking preview is read-only.");
  const blankPractical = await save(candidateLabel, "expassway-exam-practice-0625-mock-1-paper-6-questions.pdf");
  assert.match(blankPractical.text, /Plot temperature against time\./);
  assert.match(blankPractical.text, /Temperature \/ °C/);
  assert.match(blankPractical.text, /Question 4 for the practical fixture\./);
  assert.doesNotMatch(blankPractical.text, /Worked answer/);
  assert.ok(blankPractical.operators.includes(OPS.paintImageXObject), "The candidate PDF includes the question figure.");
  assert.ok(blankPractical.operators.filter((operation) => operation === OPS.constructPath).length >= 57,
    "The candidate PDF includes a vector graph grid and ruled answer spaces.");
  await page.emulateMedia({ media: "print" });
  assert.equal(await marking.isVisible(), false);
  const blankGraph = page.locator("#mock-q1 .mock-plot");
  assert.equal(await blankGraph.isVisible(), true);
  assert.equal(await blankGraph.locator("canvas").isVisible(), false);
  assert.match(await blankGraph.evaluate((el) => getComputedStyle(el, "::before").backgroundImage), /linear-gradient/);
  assert.equal(await page.locator(".mock-answer").first().evaluate((el) => getComputedStyle(el, "::after").content), '""');
  assert.equal(await page.locator(".mock-answer textarea").first().isVisible(), false);
  const { text: printedText } = await readPdf(await page.pdf({ preferCSSPageSize: true }));
  assert.match(printedText, /Question 1 for the practical fixture\./);
  assert.match(printedText, /Question 4 for the practical fixture\./);
  assert.doesNotMatch(printedText, /Start timed paper|Clear graph|Worked answer|Save answers PDF/);
  await page.emulateMedia({ media: "screen" });
  await viewMarking.click();
  await start();
  const graphQuestion = page.locator("#mock-q1");
  assert.equal(await graphQuestion.getByRole("button", { name: "AI grading" }).count(), 0);
  assert.equal(await graphQuestion.getByRole("button", { name: "AI hint" }).isVisible(), true);
  const practicalAi = page.locator("#mock-q2");
  await practicalAi.getByRole("textbox").first().fill("Temperature falls as time passes.");
  await practicalAi.getByRole("textbox").last().fill("Notes about the graph.");
  await practicalAi.getByRole("button", { name: "AI grading" }).click();
  await practicalAi.getByRole("heading", { name: "AI grading · 1 / 2" }).waitFor();
  assert.equal(await practicalAi.getByText("Use the marking points to self-assess graphs.").isVisible(), true);
  assert.deepEqual(aiRequests.at(-1), {
    code: "0625", action: "grade", questionId: "mock-structured-2", language: "en", mock: 6, set: 1,
    answers: [{ partId: "a", text: "Temperature falls as time passes." }],
  });
  assert.equal(submissions.length, 1);
  const canvas = graphQuestion.getByLabel("Plotting grid");
  await canvas.scrollIntoViewIfNeeded();
  assert.equal(await canvas.evaluate((el) => getComputedStyle(el).touchAction), "none");
  const { x, y, width, height } = await canvas.boundingBox();
  assert.ok(width < 390);
  const inkPixels = () => canvas.evaluate((el) => {
    const { data } = el.getContext("2d").getImageData(0, 0, el.width, el.height);
    let count = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset] < 100) count++;
    }
    return count;
  });
  assert.equal(await inkPixels(), 0);
  await page.mouse.move(x + width * 0.25, y + height * 0.6);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.75, y + height * 0.4, { steps: 6 });
  await page.mouse.up();
  const drawnPixels = await inkPixels();
  assert.ok(drawnPixels > 0);
  await page.reload();
  await canvas.waitFor();
  assert.equal(await inkPixels(), drawnPixels);
  await graphQuestion.getByRole("button", { name: "Clear graph" }).click();
  assert.equal(await inkPixels(), 0);
  await page.clock.fastForward(60 * 60_000);
  await page.getByText("Self-assessed score 0 / 40").waitFor();
  const markedPractical = await save(answerLabel, "expassway-exam-practice-0625-mock-1-paper-6-answers.pdf");
  assert.match(markedPractical.text, /Worked answer for the practical fixture\./);
  assert.match(markedPractical.text, /Award mark 12 for this point\./);
  await page.getByRole("checkbox", { name: "Award mark 1 for this point." }).first().check();
  await page.getByText("Self-assessed score 1 / 40").waitFor();
  await paperGrade.click();
  await page.getByText("AI grading score 1 / 20", { exact: true }).waitFor();
  assert.deepEqual(paperGradeRequests.at(-1), {
    code: "0625", paperId: "test-paper-6", language: "en",
    fields: { "mock-structured-2/a": "Temperature falls as time passes." },
  });
  assert.deepEqual(submissions[1], { path: `${bankUrl}/mocks/6/submit`, choices: [] });
  const checkRow = page.locator("#mock-q1 .original-rubric label").first();
  assert.equal(await checkRow.evaluate((element) => getComputedStyle(element).display), "grid");
  const checkBounds = await checkRow.locator("input").boundingBox();
  const textBounds = await checkRow.locator("span").boundingBox();
  assert.ok(checkBounds.width <= 18 && textBounds.x > checkBounds.x && Math.abs(textBounds.y - checkBounds.y) < 8);
  const savePanel = page.locator(".mock-save-panel");
  await savePanel.waitFor({ state: "hidden" });
  assert.equal(storedAttempts.get("Bearer practice-fixture/0625/test-paper-6").attempt.finished, true);
  assert.doesNotMatch(await savePanel.textContent(), /Progress saved to your account|进度已保存到账号/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  const submissionCountBeforeReplay = submissions.length;
  await page.reload();
  await page.getByText("Self-assessed score 1 / 40").waitFor();
  assert.equal(await page.locator("#mock-q2 textarea").first().inputValue(), "Temperature falls as time passes.");
  assert.equal(submissions.length, submissionCountBeforeReplay, "Restoring submitted answers does not post another submission.");
  await page.getByRole("button", { name: "Start a new attempt" }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await savePanel.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Review previous submission" }).click();
  await page.getByText("Self-assessed score 1 / 40").waitFor();
  assert.equal(await page.getByRole("checkbox", { name: "Award mark 1 for this point." }).first().isDisabled(), true);
  await page.getByRole("button", { name: "Return to current attempt" }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  const newDevice = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 } });
  await newDevice.route("**/*", fixtureRoute);
  await newDevice.addInitScript(() => localStorage.setItem("alevel.authToken", "practice-fixture"));
  const secondSession = await newDevice.newPage();
  await secondSession.goto(`${entry}&mock=6`);
  await secondSession.getByRole("button", { name: "Review previous submission" }).click();
  await secondSession.getByText("Self-assessed score 1 / 40").waitFor();
  assert.equal(await secondSession.locator("#mock-q2 textarea").first().inputValue(), "Temperature falls as time passes.");
  await secondSession.getByRole("button", { name: "Return to current attempt" }).click();
  await secondSession.getByRole("button", { name: "Start timed paper" }).waitFor();
  const concurrentKey = "Bearer practice-fixture/0625/test-paper-6";
  const serverAttempt = storedAttempts.get(concurrentKey);
  const conflictStartedAt = await page.evaluate(() => Date.now());
  storedAttempts.set(concurrentKey, {
    ...serverAttempt, revision: serverAttempt.revision + 1,
    attempt: { startedAt: conflictStartedAt, finished: false, marks: {}, fields: { "mock-structured-1/a": "Saved from the other device." } },
  });
  await secondSession.getByRole("button", { name: "Start timed paper" }).click();
  const serverChoice = secondSession.getByRole("button", { name: "Use account progress" });
  await serverChoice.click();
  assert.equal(await secondSession.locator("#mock-q1 textarea").inputValue(), "Saved from the other device.");
  await newDevice.close();
  const secondAccount = await context.newPage();
  await secondAccount.goto(`${entry}&mock=6`);
  await secondAccount.getByRole("button", { name: "Review previous submission" }).waitFor();
  await secondAccount.evaluate(() => localStorage.setItem("alevel.authToken", "different-fixture"));
  await secondAccount.reload();
  await secondAccount.getByRole("button", { name: "Start timed paper" }).waitFor();
  assert.equal(await secondAccount.getByRole("button", { name: "Review previous submission" }).count(), 0);
  await secondAccount.evaluate(() => localStorage.setItem("alevel.authToken", "practice-fixture"));
  await secondAccount.close();

  await openCourse();
  await page.getByRole("link", { name: /Mechanics topic paper/ }).click();
  await page.getByRole("heading", { name: "Revision notes" }).waitFor();
  await page.getByText("Worked example", { exact: true }).waitFor();
  await page.getByText("Watch for", { exact: true }).waitFor();
  assert.equal(await page.locator(".mock-questions").isVisible(), false);
  const requestsBeforeTopicMarking = answerRequests.length;
  await viewMarking.click();
  await marking.getByText("Award the stated mark.", { exact: true }).last().waitFor();
  assert.equal(answerRequests.length, requestsBeforeTopicMarking, "Topic marking uses the locally available answer data.");
  await viewMarking.click();
  const topicNotes = await save(notesLabel, "expassway-exam-practice-0625-topic-theory-revision-notes.pdf");
  assert.match(topicNotes.text, /Worked example Calculate an example\./);
  assert.doesNotMatch(topicNotes.text, /Experimental skills paper/);
  assert.equal(await page.locator(".mock-cover .mock-pdf-actions button").count(), 3);
  const topicQuestions = await save(candidateLabel, "expassway-exam-practice-0625-topic-theory-questions.pdf");
  assert.match(topicQuestions.text, /Section A · Multiple choice/);
  assert.match(topicQuestions.text, /Section B · Structured questions/);
  assert.match(topicQuestions.text, /Question 45 \[1 mark\]/);
  assert.doesNotMatch(topicQuestions.text, /Topic MCQ explanation|Worked answer/);
  const topicAnswers = await save(answerLabel, "expassway-exam-practice-0625-topic-theory-answers.pdf");
  assert.match(topicAnswers.text, /40\. A\. One/);
  assert.match(topicAnswers.text, /45\. 1 mark/);
  await page.getByRole("button", { name: "Start paper" }).click();
  assert.equal(await page.locator(".mock-question:visible").count(), 45);
  assert.equal(await page.getByRole("radio").count(), 160);
  assert.equal(await page.locator("textarea").count(), 5);
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).check();
  await page.locator("#mock-q41 textarea").fill("My result with units.");
  const topicAi = page.locator("#mock-q41");
  await topicAi.getByRole("button", { name: "AI grading" }).click();
  await topicAi.getByRole("heading", { name: "AI grading · 1 / 2" }).waitFor();
  assert.deepEqual(aiRequests.at(-1), {
    code: "0625", action: "grade", questionId: "paper-topic-written-0", language: "en",
    answers: [{ partId: "a", text: "My result with units." }],
  });
  await page.reload();
  assert.equal(await page.locator("#mock-q41 textarea").inputValue(), "My result with units.");
  await submit();
  await page.getByText("Self-assessed score 1 / 45").waitFor();
  await page.getByRole("checkbox", { name: "Award the stated mark." }).first().check();
  await page.getByText("Self-assessed score 2 / 45").waitFor();
  await paperGrade.click();
  await page.getByText("AI grading score 2 / 45", { exact: true }).waitFor();
  assert.deepEqual(paperGradeRequests.at(-1), {
    code: "0625", paperId: "topic-theory", language: "en",
    fields: { "paper-topic-mcq-0": 0, "paper-topic-written-0/a": "My result with units." },
  });
  assert.equal(submissions.length, 2, "Topic attempts are marked locally.");
  await page.getByRole("link", { name: "All papers and topics" }).click();
  await page.getByRole("link", { name: /Experimental skills paper/ }).click();
  await page.getByRole("button", { name: "Start paper" }).click();
  assert.equal(await page.locator(".mock-question:visible").count(), 5);
  assert.equal(await page.getByRole("radio").count(), 0);
  await page.getByLabel("Plotting grid").waitFor();

  await openCourse();
  await page.getByText("Mock 2", { exact: true }).click();
  await page.locator('.mock-set:has(button[aria-expanded="true"])').getByRole("link", { name: /Paper 1 ·/ }).last().click();
  await page.waitForURL(/mock=1&set=2/);
  await start();
  await submit();
  await page.getByText("Score 0 / 40", { exact: true }).waitFor();
  assert.equal(submissions[2].set, "2");
  const secondMockAnswers = await save(answerLabel, "expassway-exam-practice-0625-mock-2-paper-1-answers.pdf");
  assert.match(secondMockAnswers.text, /Mock 2/);
  await page.getByRole("button", { name: "Start a new attempt" }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await checkDownloadPair();
  assert.equal(await paperGrade.count(), 0);

  await page.goto(entry.replace("0625", "9618"));
  const computerTopics = page.locator("#practiceByTopic");
  await computerTopics.waitFor();
  assert.equal(await computerTopics.getByRole("button", { name: "Practice by topic" }).getAttribute("aria-expanded"), "true");
  await computerTopics.getByRole("button", { name: "Check answer" }).waitFor();
  const computerMcq = computerTopics.locator(".original-question").first();
  const mcqPreviewButton = computerMcq.getByRole("button", { name: "View marking" });
  await mcqPreviewButton.press("Enter");
  assert.equal(await mcqPreviewButton.getAttribute("aria-expanded"), "true");
  assert.equal(await computerMcq.getByRole("heading", { name: "Correct answer: A. One" }).isVisible(), true);
  assert.equal(await computerMcq.getByRole("radio", { checked: true }).count(), 0);
  await computerMcq.getByRole("radio", { name: "A. One" }).check();
  await computerMcq.getByRole("button", { name: "Check answer" }).click();
  assert.equal(await mcqPreviewButton.getAttribute("aria-expanded"), "false");
  assert.equal(await computerMcq.getByRole("heading", { name: "Correct · 1 / 1" }).isVisible(), true);
  const computerWritten = computerTopics.locator("#computer-topic-written");
  const writtenPreviewButton = computerWritten.getByRole("button", { name: "View marking" });
  await writtenPreviewButton.click();
  assert.equal(await writtenPreviewButton.getAttribute("aria-expanded"), "true");
  assert.equal(await computerWritten.getByRole("textbox").inputValue(), "");
  assert.equal(await computerWritten.locator("pre").textContent(), "SELECT Title FROM Books;");
  assert.equal(await computerWritten.getByText("Selects Title.", { exact: true }).isVisible(), true);
  assert.equal(await computerWritten.getByRole("checkbox").count(), 0);
  const computerGradeButton = computerWritten.getByRole("button", { name: "AI grading" });
  const requestsWithoutAnswer = aiRequests.length;
  await computerGradeButton.click();
  await computerWritten.getByText("Write at least one answer before requesting AI grading.").waitFor();
  assert.equal(aiRequests.length, requestsWithoutAnswer);
  await computerWritten.getByRole("textbox").fill("SELECT Title FROM Books;");
  const { promise: delayedGrade, resolve: finishGrade } = Promise.withResolvers();
  aiGate = delayedGrade;
  const gradeRequest = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/original-practice/9618/ai/grade");
  await computerGradeButton.click();
  await gradeRequest;
  assert.equal(await computerGradeButton.isDisabled(), true);
  await computerWritten.getByRole("textbox").fill("SELECT Title FROM Books WHERE ID = 1;");
  finishGrade();
  aiGate = undefined;
  await computerWritten.getByText("Answer changed. Request AI grading again for the updated answer.").waitFor();
  await page.waitForFunction(() => !document.querySelector("#computer-topic-written .original-ai button:last-child").disabled);
  assert.equal(await computerWritten.getByRole("heading", { name: "AI grading · 1 / 2" }).count(), 0);
  await computerGradeButton.click();
  await computerWritten.getByRole("heading", { name: "AI grading · 1 / 2" }).waitFor();
  assert.deepEqual(aiRequests.at(-1), {
    code: "9618", action: "grade", questionId: "computer-topic-written", language: "en",
    answers: [{ partId: "a", text: "SELECT Title FROM Books WHERE ID = 1;" }],
  });
  await computerWritten.getByRole("button", { name: "Show answer and marks" }).click();
  assert.equal(await writtenPreviewButton.getAttribute("aria-expanded"), "false");
  await computerWritten.getByRole("checkbox", { name: "Selects Title." }).check();
  assert.equal(await computerWritten.getByText("Self-assessed score: 1 / 2", { exact: true }).isVisible(), true);
  assert.equal(await computerWritten.getByRole("heading", { name: "AI grading · 1 / 2" }).isVisible(), true);
  await computerTopics.locator(".mock-save-panel").waitFor({ state: "hidden" });
  await page.reload();
  await computerWritten.getByText("Self-assessed score: 1 / 2", { exact: true }).waitFor();
  assert.equal(await computerWritten.getByRole("textbox").inputValue(), "SELECT Title FROM Books WHERE ID = 1;");
  assert.equal(await computerWritten.getByRole("checkbox", { name: "Selects Title." }).isChecked(), true);
  assert.equal(await computerMcq.getByRole("heading", { name: "Correct · 1 / 1" }).isVisible(), true);
  const topicGrade = computerTopics.getByRole("button", { name: "AI grade this topic", exact: true });
  const topicScore = computerTopics.getByText("AI grading score 2 / 3", { exact: true });
  await topicGrade.click();
  await topicScore.waitFor();
  assert.equal(await computerTopics.getByText("Topic self-assessed score 2 / 3", { exact: true }).isVisible(), true);
  assert.deepEqual(paperGradeRequests.at(-1), {
    code: "9618", paperId: "topic-1", language: "en",
    fields: { "topic-question-1": 0, "computer-topic-written/a": "SELECT Title FROM Books WHERE ID = 1;" },
  });
  await computerWritten.getByRole("textbox").fill("Edited after grading.");
  assert.equal(await topicScore.count(), 0);
  const computerHint = computerMcq.getByRole("button", { name: "AI hint" });
  nextAiFailure = 429;
  await computerHint.click();
  await computerMcq.getByText("Please wait 13 seconds before another AI request.").waitFor();
  nextAiFailure = 503;
  await computerHint.click();
  await computerMcq.getByText("The AI service is busy or unavailable. Please try again shortly.").waitFor();
  await computerHint.click();
  await computerMcq.getByText("Think about the relationship required by the question.").waitFor();
  const computerAnswers = await save("All practice answers PDF", "expassway-exam-practice-9618-answers.pdf");
  const computerTopicNotes = await save(`Save revision notes PDF · ${legacyTopics[0].title.en}`,
    "expassway-exam-practice-9618-topic-1-revision-notes.pdf", "Save revision notes PDF");
  assert.match(computerTopicNotes.text, /Worked example Calculate an example/);
  assert.match(computerAnswers.text, /Computer Science/);
  assert.match(computerAnswers.text, /1\. A\. One/);
  await page.goto(entry);
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  const chineseNotes = await save("全部复习笔记 PDF", "expassway-exam-practice-0625-revision-notes.pdf");
  assert.ok(chineseNotes.operators.includes(OPS.paintImageXObject), "Chinese PDF text is rendered as images by the shared exporter.");
  await page.goto(`${entry}&mock=1&set=2`);
  const chineseAnswers = page.getByRole("button", { name: "保存答案 PDF", exact: true });
  await chineseAnswers.waitFor();
  assert.equal(await chineseAnswers.isEnabled(), true);
  await page.getByRole("button", { name: "保存试题 PDF", exact: true }).waitFor();
  await marking.getByText("查看评分标准", { exact: true }).waitFor();
  assert.equal(await page.getByRole("link", { name: "ExPassWay", exact: true }).isVisible(), true);

  const previousRequests = bankRequests;
  await page.evaluate(() => {
    localStorage.setItem("alevel.language", "en");
    localStorage.setItem("alevel.authToken", "practice-fixture");
  });
  await page.goto(subjectEntry);
  const practice = page.getByRole("tabpanel", { name: "Exam practice" });
  await practice.getByRole("region", { name: "Mock papers", exact: true }).waitFor();
  assert.equal(await practice.getByText("Full mock papers", { exact: true }).count(), 0);
  assert.equal(await practice.locator("#originalMockPapers").getByText("Paper 5 requires a supervised laboratory.", { exact: false }).count(), 0);
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.evaluate(() => { window.inlinePracticeDocument = true; });

  await practice.getByRole("link", { name: /Mechanics topic paper/ }).click();
  await page.waitForURL(/subject\.html\?subject=0625&view=practice&topic=topic-theory/);
  await practice.getByRole("heading", { name: "Revision notes" }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), "originalTitle");
  await page.goBack();
  await practice.getByRole("region", { name: "Mock papers", exact: true }).waitFor();
  await page.goForward();
  await practice.getByRole("heading", { name: "Revision notes" }).waitFor();
  await practice.getByRole("link", { name: "All papers and topics" }).click();
  await practice.getByText("Mock 2", { exact: true }).click();
  await practice.locator('.mock-set:has(button[aria-expanded="true"])').getByRole("link", { name: /Paper 1 ·/ }).last().click();
  await page.waitForURL(/subject\.html\?subject=0625&view=practice&mock=1&set=2/);
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await checkDownloadPair();
  await capture("mock-inline-before-start-mobile.png");
  const submissionCountBeforeInlineDownload = submissions.length;
  const inlinePreStartAnswers = await save(answerLabel, "expassway-exam-practice-0625-mock-2-paper-1-answers.pdf");
  assert.match(inlinePreStartAnswers.text, /Worked MCQ explanation/);
  assert.equal(answerRequests.at(-1), `${bankUrl}/mocks/1/answers?set=2`);
  assert.equal(submissions.length, submissionCountBeforeInlineDownload);
  await viewMarking.click();
  await marking.getByText("Worked MCQ explanation.", { exact: true }).first().waitFor();
  await viewMarking.click();
  assert.equal(await page.getByRole("button", { name: "Start timed paper" }).isVisible(), true);
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".subject-hero").isVisible(), false);
  assert.equal(await page.locator(".subject-tabs").isVisible(), false);
  await practice.locator("#mock-q40").waitFor();
  await page.emulateMedia({ media: "screen" });
  await start();
  await practice.locator("#mock-q40").scrollIntoViewIfNeeded();
  const inlineToolbar = await practice.locator(".mock-toolbar").first().boundingBox();
  const subjectTopbar = await page.locator(".subject-topbar").boundingBox();
  assert.ok(inlineToolbar.y >= 0 && inlineToolbar.y <= 1 && subjectTopbar.y + subjectTopbar.height <= 0);
  const choice = practice.locator("#mock-q2").getByRole("radio", { name: "A. One" });
  await choice.check();
  await practice.locator("#mock-q2").getByRole("button", { name: "AI hint" }).click();
  await practice.locator("#mock-q2").getByText("Think about the relationship required by the question.").waitFor();
  assert.deepEqual(aiRequests.at(-1), {
    code: "0625", action: "hint", questionId: "mock-mcq-2", language: "en", mock: 1, set: 2,
  });
  await choice.evaluate((radio) => { radio.dataset.sameAttemptElement = "true"; });
  await page.getByRole("tab", { name: "Syllabus" }).click();
  assert.equal(await practice.isVisible(), false);
  const timeOnSubjectTabExit = await page.locator("#mockClock").textContent();
  await page.clock.fastForward(46 * 60_000);
  assert.equal(await page.locator("#mockClock").textContent(), timeOnSubjectTabExit);
  assert.equal(new URL(page.url()).searchParams.get("mock"), "1");
  await page.getByRole("tab", { name: "Exam practice" }).click();
  assert.equal(await choice.isChecked(), true);
  assert.equal(await choice.getAttribute("data-same-attempt-element"), "true");
  const timerValue = async () => {
    const [minutes, seconds] = (await page.locator("#mockClock").textContent()).split(":").map(Number);
    return minutes * 60 + seconds;
  };
  const timeBeforeLeaving = await timerValue();
  await practice.getByRole("link", { name: "All papers and topics" }).click();
  await practice.getByRole("button", { name: "Mock 2", exact: true }).waitFor();
  const submissionCountOnLeaving = submissions.length;
  await page.clock.fastForward(46 * 60_000);
  assert.equal(submissions.length, submissionCountOnLeaving);
  await page.goBack();
  await choice.waitFor();
  assert.equal(await choice.isChecked(), true);
  assert.ok(Math.abs(await timerValue() - timeBeforeLeaving) <= 2, "Time on the practice index is excluded from the timer.");

  await page.locator("#subjectLanguage").click();
  await page.getByRole("button", { name: "交卷", exact: true }).first().waitFor();
  const selectedChinese = page.locator("#subjectPracticeHost #mock-q2").getByRole("radio", { name: "A. One" });
  assert.equal(await selectedChinese.isChecked(), true);
  assert.equal(await chineseAnswers.isEnabled(), true);
  await page.locator("#subjectLanguage").click();
  await submit();
  await practice.getByText("Score 1 / 40", { exact: true }).waitFor();
  assert.equal(submissions.at(-1).set, "2");
  assert.equal(submissions.at(-1).choices[1], 0);
  const inlineAnswers = await save(answerLabel, "expassway-exam-practice-0625-mock-2-paper-1-answers.pdf");
  assert.match(inlineAnswers.text, /Worked MCQ explanation/);
  assert.equal(await page.evaluate(() => window.inlinePracticeDocument), true, "Paper navigation keeps the same subject document.");
  assert.equal(bankRequests, previousRequests + 1, "Tab switches and practice routes reuse the original practice bank.");
  assert.deepEqual(answerRequests, [
    `${bankUrl}/mocks/1/answers`,
    `${bankUrl}/mocks/6/answers`,
    `${bankUrl}/mocks/6/answers`,
    `${bankUrl}/mocks/6/answers`,
    `${bankUrl}/mocks/6/answers`,
    `${bankUrl}/mocks/6/answers`,
    `${bankUrl}/mocks/1/answers?set=2`,
  ], "Mock marking and PDF downloads reuse a successful answer request per paper view.");
  await page.goto(entry);
  const secondSet = page.locator("#mock-set-2");
  const secondSetTitle = secondSet.getByRole("button", { name: "Mock 2", exact: true });
  await secondSetTitle.waitFor();
  assert.equal(await secondSetTitle.getAttribute("aria-expanded"), "false");
  const fullMockQuestions = await save("Full papers PDF · Mock 2", "expassway-exam-practice-0625-mock-2-full-questions.pdf", "Full papers PDF");
  assert.equal([...fullMockQuestions.text.matchAll(/Question 1 \[/g)].length, 6);
  assert.equal(await secondSetTitle.getAttribute("aria-expanded"), "false");
  const fullMockAnswers = await save("Full answers PDF · Mock 2", "expassway-exam-practice-0625-mock-2-full-answers.pdf", "Full answers PDF");
  for (const number of [1, 2, 3, 4, 5, 6]) {
    const header = new RegExp(`Paper ${number} ·`);
    assert.match(fullMockQuestions.text, header);
    assert.match(fullMockAnswers.text, header);
  }
  assert.doesNotMatch(fullMockQuestions.text, /Worked answer|Worked MCQ explanation/);
  assert.match(fullMockAnswers.text, /Worked answer for the practical fixture/);
  assert.match(fullMockAnswers.text, /Worked MCQ explanation/);
  useComputerPapers = true;
  const computingEntry = subjectEntry.replace("0625", "9618");
  const migratedKey = "Bearer practice-fixture/9618/databases";
  storedAttempts.set(migratedKey, { revision: 1, previous: null, attempt: {
    startedAt: Date.now() - 20_000, finished: true,
    fields: { "computer-topic-written/a": "SELECT Title FROM Books;" },
    marks: { "checked/computer-topic-written": true, "computer-topic-written/a/0": true },
  } });
  await page.goto(computingEntry);
  await page.getByRole("region", { name: "Mock papers", exact: true }).waitFor();
  assert.equal(await page.locator("#originalMockPapers .mock-paper-grid a").count(), 12);
  await page.getByRole("link", { name: /Databases topic paper/ }).click();
  await page.waitForURL(/subject=9618&view=practice&topic=databases/);
  const migratedAnswer = page.locator("#mock-q1 textarea");
  await migratedAnswer.waitFor();
  assert.equal(await migratedAnswer.inputValue(), "SELECT Title FROM Books;");
  assert.equal(await migratedAnswer.isEditable(), true);
  await page.locator(".mock-save-panel").waitFor({ state: "hidden" });
  const migrated = storedAttempts.get(migratedKey);
  assert.equal(migrated.attempt.finished, false);
  assert.equal(migrated.attempt.marks["computer-topic-written/a/0"], true);
  assert.equal(migrated.attempt.marks["checked/computer-topic-written"], undefined);
  assert.equal(migrated.previous.marks["checked/computer-topic-written"], true);
  await page.getByRole("button", { name: "Review previous submission" }).click();
  await page.getByText("Self-assessed score 1 / 2", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Return to current attempt" }).click();
  await migratedAnswer.waitFor();
  await submit();
  await page.getByText("Self-assessed score 1 / 2", { exact: true }).waitFor();
  await page.getByRole("link", { name: "All papers and topics" }).click();
  const programTopic = page.getByRole("link", { name: /Programming practice paper/ });
  await programTopic.waitFor();
  assert.match(await programTopic.textContent(), /1 programming tasks/);
  await programTopic.click();
  await page.getByRole("button", { name: "Start paper", exact: true }).click();
  assert.equal(await page.locator("#mock-q1 pre").textContent(), programStarter);
  await page.getByRole("link", { name: "All papers and topics" }).click();
  const computingMock = page.locator("#mock-set-2");
  const computingBundlePdf = await save("Full papers PDF · Mock 2",
    "expassway-exam-practice-9618-mock-2-full-questions.pdf", "Full papers PDF");
  assert.equal([...computingBundlePdf.text.matchAll(/Question 1 \[/g)].length, 4);
  assert.match(computingBundlePdf.text, /def count_items\(values\)/);
  const computingBundleAnswers = await save("Full answers PDF · Mock 2",
    "expassway-exam-practice-9618-mock-2-full-answers.pdf", "Full answers PDF");
  assert.match(computingBundleAnswers.text, /return len\(values\)/);
  await computingMock.getByRole("button", { name: "Mock 2", exact: true }).click();
  await computingMock.getByRole("link", { name: /Paper 4 · Practical Programming/ }).click();
  await page.waitForURL(/subject=9618&view=practice&mock=4&set=2/);
  await start();
  assert.match(await page.locator("#mockClock").textContent(), /^(150:00|149:5\d)$/);
  let codeAnswer = page.locator("#mock-q1 textarea");
  await codeAnswer.fill(programAnswer);
  assert.equal(await codeAnswer.getAttribute("spellcheck"), "false");
  await page.locator(".mock-save-panel").waitFor({ state: "hidden" });
  await page.reload();
  codeAnswer = page.locator("#mock-q1 textarea");
  await codeAnswer.waitFor();
  assert.equal(await codeAnswer.inputValue(), programAnswer);
  await submit();
  const programMarking = page.locator("#mock-q1 .mock-marking");
  await programMarking.waitFor();
  assert.equal(await programMarking.locator("pre").textContent(), programAnswer);
  await programMarking.getByRole("checkbox", { name: "Returns the correct count." }).check();
  await page.getByText("Self-assessed score 1 / 75", { exact: true }).waitFor();
  await paperGrade.click();
  await page.getByText("AI grading score 1 / 1", { exact: true }).waitFor();
  assert.deepEqual(paperGradeRequests.at(-1), {
    code: "9618", paperId: "computing-mock-2-4", language: "en", fields: { "programming-question/a": programAnswer },
  });
  const injectedAiErrors = errors.filter((error) =>
    /status of (429|503) \(.+\) https:\/\/physics-course\.test\/api\/original-practice\/9618\/ai\/hint$/.test(error));
  assert.equal(injectedAiErrors.length, 2);
  assert.deepEqual(errors.filter((error) => !injectedAiErrors.includes(error)), []);
  console.log("Practice browser smoke passed (standalone and subject, navigation, attempt state, marking, downloads and print).");
} finally {
  await browser.close();
}
