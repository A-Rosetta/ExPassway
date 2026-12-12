import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright";
import { PHYSICS_MOCK_COMPONENTS, PHYSICS_TOPIC_GROUPS } from "../shared/physics-0625-blueprint.js";

const root = new URL("../", import.meta.url);
const entry = "https://physics-course.test/pages/original-practice.html?subject=0625";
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
const note = { concept: copy("Apply the concept."), example: copy("Calculate an example."), pitfall: copy("Check the units.") };
const createWritten = (id, stem, graph = false) => ({ id, type: "structured", stem: copy(stem), parts: [{
  id: "a", prompt: copy("Explain the measurement."), answer: copy("Worked answer for this topic."), criteria: [copy("Award the stated mark.")], graph,
}] });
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
    parts: [{ id: "a", prompt: copy(index === 0 ? "Plot temperature against time." : "Explain the result."), marks, graph: index === 0 }],
  })),
};
const marking = practical.questions.map(({ id, parts }) => ({ id, parts: parts.map((part) => ({
  id: part.id, answer: copy("Worked answer for the practical fixture."),
  criteria: Array.from({ length: part.marks }, (_, index) => copy(`Award mark ${index + 1} for this point.`)),
})) }));
const csp = (await readFile(new URL("_headers", root), "utf8")).match(/^\s*Content-Security-Policy:\s*(.+)$/m)[1].trim();
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("scripts/original-practice.js", root))], bundle: true,
  format: "iife", platform: "browser", target: "es2022", write: false,
});
const mime = { html: "text/html", css: "text/css", js: "text/javascript" };
const browser = await chromium.launch({ headless: true });
const errors = [];
const submissions = [];

try {
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 900 } });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(entry).origin) return route.fulfill({ status: 200, body: "" });
    const path = url.pathname;
    const respond = (data) => route.fulfill({ json: { data } });
    if (path === bankUrl) return respond({ subject, mockPapers: [...mockPapers, ...secondMock, ...thirdMock], topics, status: "published" });
    if (path === "/api/original-practice/9618") return respond({ subject: computerScience, topics: legacyTopics.slice(0, 1), status: "published" });
    if (path === `${bankUrl}/mocks/1`) return respond(url.searchParams.get("set") === "2" ? { ...mcq, ...secondMock[0] } : mcq);
    if (path === `${bankUrl}/mocks/6`) return respond(practical);
    if (path.endsWith("/submit")) {
      const { choices } = route.request().postDataJSON();
      submissions.push({ path, choices, ...(url.searchParams.has("set") ? { set: url.searchParams.get("set") } : {}) });
      if (path === `${bankUrl}/mocks/6/submit`) return respond({ mode: "self-assessment", marking });
      const results = mcq.questions.map(({ id }, index) => ({ id, correctIndex: 0, earned: choices[index] === 0 ? 1 : 0, explanation: copy("Worked MCQ explanation.") }));
      return respond({ mode: "automatic", score: results.reduce((sum, item) => sum + item.earned, 0), marking: results });
    }
    if (path === "/scripts/original-practice.bundle.js") {
      return route.fulfill({ contentType: mime.js, body: bundle.outputFiles[0].text });
    }
    if (!/^\/(pages|scripts|assets)\/[\w.-]+\.(html|css|js)$/.test(path)) return route.fulfill({ status: 404 });
    return route.fulfill({ headers: { "Content-Security-Policy": csp }, contentType: mime[path.split(".").at(-1)],
      body: await readFile(new URL(path.slice(1), root)) });
  });
  const page = await context.newPage();
  await page.clock.install();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  const openCourse = async () => {
    await page.goto(entry);
    await page.getByRole("heading", { name: "Full mock papers" }).waitFor();
    assert.match(await page.title(), /Physics.*Exam practice/);
    assert.equal(await page.locator("#originalMockPapers .mock-paper-grid a").count(), 18);
    assert.equal(await page.locator("#practiceByTopic").getAttribute("open"), null);
  };
  const start = () => page.getByRole("button", { name: "Start timed paper" }).click();
  const submit = () => page.getByRole("button", { name: "Submit paper" }).first().click();

  await openCourse();
  await page.getByText("Practice by topic", { exact: true }).click();
  await page.getByRole("link", { name: /1\. Motion, forces and energy/ }).click();
  assert.equal(await page.locator("#syllabus-1").getAttribute("open"), "");
  await page.getByRole("link", { name: /Paper 1 ·/ }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  assert.equal(await page.locator(".mock-questions").isVisible(), false);
  await page.emulateMedia({ media: "print" });
  await page.locator("#mock-q40").waitFor();
  assert.equal(await page.locator(".mock-toolbar").first().isVisible(), false);
  assert.equal(await page.locator("#mock-q1 input").first().isVisible(), false);
  await page.emulateMedia({ media: "screen" });
  await start();
  assert.match(await page.locator("#mockClock").textContent(), /^(45:00|44:5\d)$/);
  assert.equal(await page.locator(".mock-question").count(), 40);
  assert.equal(await page.getByRole("radio").count(), 160);
  await page.locator("#mock-q40").scrollIntoViewIfNeeded();
  const toolbar = await page.locator(".mock-toolbar").first().boundingBox();
  const navigation = await page.locator(".practice-topbar").boundingBox();
  assert.ok(toolbar.y >= 0 && toolbar.y <= 1 && navigation.y + navigation.height <= 0, "The timer remains at the top of the viewport while answering.");
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).check();
  await page.locator("#mock-q2").getByRole("radio", { name: "B. Two" }).check();
  await page.reload();
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).waitFor();
  assert.equal(await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).isChecked(), true);
  await submit();
  await page.getByText("Score 1 / 40", { exact: true }).waitFor();
  assert.deepEqual(submissions[0].choices, [0, 1, ...Array(38).fill(null)]);
  assert.equal(await page.locator(".mock-marking:visible").count(), 40);
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".mock-marking").first().isVisible(), false);
  assert.equal(await page.locator("#mock-q1 .practice-choice-option").first().evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");

  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 390, height: 844 });
  await openCourse();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByRole("link", { name: /Paper 6 ·/ }).click();
  await page.getByRole("button", { name: "Start timed paper" }).waitFor();
  await page.emulateMedia({ media: "print" });
  const blankGraph = page.locator(".mock-plot");
  assert.equal(await blankGraph.isVisible(), true);
  assert.equal(await blankGraph.locator("canvas").isVisible(), false);
  assert.match(await blankGraph.evaluate((el) => getComputedStyle(el, "::before").backgroundImage), /linear-gradient/);
  assert.equal(await page.locator(".mock-answer").first().evaluate((el) => getComputedStyle(el, "::after").content), '""');
  assert.equal(await page.locator(".mock-answer textarea").first().isVisible(), false);
  const pdfBytes = await page.pdf({ preferCSSPageSize: true });
  const pdfLoad = getDocument({ data: new Uint8Array(pdfBytes) });
  const pdf = await pdfLoad.promise;
  let printedText = "";
  for (let number = 1; number <= pdf.numPages; number++) {
    const printPage = await pdf.getPage(number);
    const { items } = await printPage.getTextContent();
    printedText += items.map((item) => "str" in item ? item.str : "").join(" ") + "\n";
  }
  await pdfLoad.destroy();
  assert.match(printedText, /Question 1 for the practical fixture\./);
  assert.match(printedText, /Question 4 for the practical fixture\./);
  assert.doesNotMatch(printedText, /Start timed paper|Clear graph|Worked answer/);
  await page.emulateMedia({ media: "screen" });
  await start();
  const canvas = page.getByLabel("Plotting grid");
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
  await page.getByRole("button", { name: "Clear graph" }).click();
  assert.equal(await inkPixels(), 0);
  await page.clock.fastForward(60 * 60_000);
  await page.getByText("Self-assessed score 0 / 40").waitFor();
  await page.getByRole("checkbox", { name: "Award mark 1 for this point." }).first().check();
  await page.getByText("Self-assessed score 1 / 40").waitFor();
  assert.deepEqual(submissions[1], { path: `${bankUrl}/mocks/6/submit`, choices: [] });

  await openCourse();
  await page.getByText("Practice by topic", { exact: true }).click();
  await page.getByRole("link", { name: /Mechanics topic paper/ }).click();
  await page.getByRole("heading", { name: "Revision notes" }).waitFor();
  await page.getByText("Worked example", { exact: true }).waitFor();
  await page.getByText("Watch for", { exact: true }).waitFor();
  assert.equal(await page.locator(".mock-questions").isVisible(), false);
  await page.getByRole("button", { name: "Start paper" }).click();
  assert.equal(await page.locator(".mock-question:visible").count(), 45);
  assert.equal(await page.getByRole("radio").count(), 160);
  assert.equal(await page.locator("textarea").count(), 5);
  await page.locator("#mock-q1").getByRole("radio", { name: "A. One" }).check();
  await page.locator("#mock-q41 textarea").fill("My result with units.");
  await page.reload();
  assert.equal(await page.locator("#mock-q41 textarea").inputValue(), "My result with units.");
  await submit();
  await page.getByText("Self-assessed score 1 / 45").waitFor();
  await page.getByRole("checkbox", { name: "Award the stated mark." }).first().check();
  await page.getByText("Self-assessed score 2 / 45").waitFor();
  assert.equal(submissions.length, 2, "Topic attempts are marked locally.");
  await page.getByRole("link", { name: "All papers and topics" }).click();
  await page.getByRole("link", { name: /Experimental skills paper/ }).click();
  await page.getByRole("button", { name: "Start paper" }).click();
  assert.equal(await page.locator(".mock-question:visible").count(), 5);
  assert.equal(await page.getByRole("radio").count(), 0);
  await page.getByLabel("Plotting grid").waitFor();

  await openCourse();
  await page.getByText("Mock 2", { exact: true }).click();
  await page.locator('.mock-set[open]').getByRole("link", { name: /Paper 1 ·/ }).last().click();
  await page.waitForURL(/mock=1&set=2/);
  await start();
  await submit();
  await page.getByText("Score 0 / 40", { exact: true }).waitFor();
  assert.equal(submissions[2].set, "2");

  await page.goto(entry.replace("0625", "9618"));
  const computerTopics = page.locator("#practiceByTopic");
  await computerTopics.waitFor();
  assert.equal(await computerTopics.getAttribute("open"), null);
  await computerTopics.locator("summary").click();
  await computerTopics.getByRole("button", { name: "Check answer" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Practice browser smoke passed (desktop and mobile, mock sets, mixed topic papers, practical graph, marking and print layout).");
} finally {
  await browser.close();
}
