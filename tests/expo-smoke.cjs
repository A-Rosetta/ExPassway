const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");

const root = path.resolve(__dirname, "..");
const categoryIds = [
  "jokes",
  "chemistry",
  "physics",
  "sports",
  "makeup",
  "fashion",
  "food",
  "animals",
  "screen",
  "logic",
];

async function main() {
  const home = await fs.readFile(path.join(root, "index.html"), "utf8");
  assert.match(home, /href="pages\/expo\.html"/, "Home needs a direct exhibition entry");
  const bank = JSON.parse(await fs.readFile(path.join(root, "assets/expo/questions.json"), "utf8"));
  assert.deepEqual(
    bank.categories.map((category) => category.id),
    categoryIds
  );
  assert.equal(bank.questions.length, 120);
  assert.equal(new Set(bank.questions.map((question) => question.id)).size, 120);
  assert.equal(new Set(bank.questions.map((question) => question.prompt)).size, 120);
  for (const category of bank.categories) {
    assert.equal(bank.questions.filter((question) => question.category === category.id).length, 12);
    assert(category.name && category.tagline && category.symbol);
    assert.match(category.symbol, /^\p{Extended_Pictographic}/u, "Topic icon must be an emoji");
  }
  for (const question of bank.questions) {
    assert(categoryIds.includes(question.category));
    assert(question.prompt && question.explanation);
    assert(question.options.length >= 2 && question.options.length <= 3);
    assert.equal(new Set(question.options).size, question.options.length);
    assert(
      Number.isInteger(question.answer) &&
        question.answer >= 0 &&
        question.answer < question.options.length
    );
    assert(["easy", "medium", "tricky"].includes(question.difficulty));
    assert(question.source.title);
    if (!["jokes", "logic"].includes(question.category))
      assert.match(question.source.url, /^https:\/\//);
    if (question.image) {
      assert.match(question.image, /^[a-z0-9-]+\.svg$/);
      assert(question.imageAlt);
      assert((await fs.stat(path.join(root, "assets/expo/images", question.image))).size > 0);
    }
  }
  if (process.argv.includes("--bank-only")) {
    console.log(
      "Expo bank: 10 categories, 120 unique questions, answers, sources and local images passed."
    );
    return;
  }
  const { chromium } = require("playwright");
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
  };
  const server = http.createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (!file.startsWith(`${root}${path.sep}`)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const contents = await fs.readFile(file);
      response.writeHead(200, {
        "Content-Type": `${mime[path.extname(file)] || "application/octet-stream"}; charset=utf-8`,
      });
      response.end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
        : {}),
    });
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install();
    await page.goto(`${base}/pages/expo.html`);
    await page.locator("[data-category]").first().waitFor();
    assert.equal(await page.locator("[data-category]").count(), 10);
    const score = page.locator("#expoScore");
    assert.equal(await score.textContent(), "0");
    assert.equal(await page.locator("#expoTopics #expoNextPerson").count(), 1);
    assert.equal(await page.locator("#expoQuestion #expoNextPerson").count(), 0);
    assert.deepEqual(
      await page.locator(".expo-topic__symbol").allTextContents(),
      bank.categories.map((category) => category.symbol)
    );
    assert.deepEqual(
      await page.evaluate(() => Object.keys(localStorage)),
      [],
      "Guest play must not require a stored login"
    );
    await page.locator('[data-category="physics"]').click();
    let questionId = await page.locator("#expoQuestion").getAttribute("data-question-id");
    const question = bank.questions.find((item) => item.id === questionId);
    assert.equal(question.category, "physics");
    assert.equal(await page.locator("#expoFeedback").isVisible(), false);
    assert.equal(await page.locator("#expoNextPerson").isVisible(), false);
    await page.locator(`[data-answer="${question.answer}"]`).click();
    assert.equal(await score.textContent(), "1", "A correct choice counts one point");
    await page.keyboard.press(String(question.answer + 1));
    assert.equal(await score.textContent(), "1", "A second choice cannot score for the same draw");
    assert.match(await page.locator("#expoFeedbackTitle").textContent(), /答对/);
    assert.equal(await page.locator("#expoExplanation").textContent(), question.explanation);
    assert.equal(
      await page.locator("#expoOptions button:disabled").count(),
      question.options.length
    );
    await page.locator("#expoNext").click();
    const secondId = await page.locator("#expoQuestion").getAttribute("data-question-id");
    assert.notEqual(secondId, questionId);
    const second = bank.questions.find((item) => item.id === secondId);
    const wrong = (second.answer + 1) % second.options.length;
    await page.keyboard.press(String(wrong + 1));
    assert.equal(
      await score.textContent(),
      "1",
      "Continuing and answering incorrectly keep the score"
    );
    assert.match(await page.locator("#expoFeedbackTitle").textContent(), /正确答案/);
    assert.equal(await page.locator(".is-correct").count(), 1);
    assert.equal(await page.locator(".is-wrong").count(), 1);
    await page.locator("#expoSource").click();
    assert.equal(await page.locator("#expoSourceLink").getAttribute("href"), second.source.url);
    await page.locator("#expoResultTopics").click();
    assert.equal(await score.textContent(), "1", "Changing topics keeps the participant's score");
    await page.locator("#expoNextPerson").click();
    assert.equal(await score.textContent(), "0", "The next participant starts from zero");
    assert.equal(await page.locator("#expoTopics").isVisible(), true);
    assert.equal(await page.locator("#expoQuestion").getAttribute("data-question-id"), null);
    assert.equal(await page.locator("#expoExplanation").textContent(), "");

    // A full deck must be exhausted before repeating a question in a topic.
    const seen = new Set();
    await page.locator('[data-category="logic"]').click();
    for (let i = 0; i < 12; i += 1) {
      questionId = await page.locator("#expoQuestion").getAttribute("data-question-id");
      assert.equal(seen.has(questionId), false);
      seen.add(questionId);
      if (bank.questions.find((item) => item.id === questionId).image) {
        await page.waitForFunction(() => {
          const image = document.getElementById("expoImage");
          return image.complete && image.naturalWidth > 0;
        });
      }
      await page.keyboard.press("1");
      await page.locator("#expoNext").click();
    }
    assert.notEqual(
      await page.locator("#expoQuestion").getAttribute("data-question-id"),
      questionId,
      "Deck rollover must not repeat the immediately previous question"
    );
    const rolloverId = await page.locator("#expoQuestion").getAttribute("data-question-id");
    const rollover = bank.questions.find((item) => item.id === rolloverId);
    await page.keyboard.press(String(rollover.answer + 1));
    const carriedScore = await score.textContent();
    assert(Number(carriedScore) > 0);
    await page.keyboard.press("Escape");
    await page.locator("#expoRandom").click();
    assert.equal(
      await score.textContent(),
      carriedScore,
      "Escape and a random draw keep the score"
    );
    await page.clock.fastForward(59000);
    assert.equal(
      await page.locator("#expoQuestion").isVisible(),
      true,
      "Do not reset an active round early"
    );
    await page.keyboard.press("Tab");
    await page.clock.fastForward(59000);
    assert.equal(
      await page.locator("#expoQuestion").isVisible(),
      true,
      "Activity renews the idle deadline"
    );
    await page.clock.fastForward(2000);
    assert.equal(
      await page.locator("#expoTopics").isVisible(),
      true,
      "Idle computer returns to topics"
    );
    assert.equal(await score.textContent(), carriedScore, "Returning from idle keeps the score");
    await page.locator('[data-category="jokes"]').click();
    await page.keyboard.press("1");
    await page.clock.fastForward(14000);
    assert.equal(
      await page.locator("#expoQuestion").isVisible(),
      true,
      "Give the full result reading time"
    );
    await page.locator("#expoNext").click();
    await page.clock.fastForward(2000);
    assert.equal(
      await page.locator("#expoQuestion").isVisible(),
      true,
      "Next question replaces the old result deadline"
    );
    await page.keyboard.press("1");
    const scoreBeforeReturn = await score.textContent();
    await page.clock.fastForward(16000);
    assert.equal(
      await page.locator("#expoTopics").isVisible(),
      true,
      "Finished round returns to topics"
    );
    assert.equal(await score.textContent(), scoreBeforeReturn, "Result timeout keeps the score");
    await page.reload();
    await page.locator("[data-category]").first().waitFor();
    assert.equal(
      await score.textContent(),
      scoreBeforeReturn,
      "Reloading the same tab keeps the score"
    );

    const screenshotDir = process.env.EXPO_SCREENSHOT_DIR;
    if (screenshotDir) {
      await fs.mkdir(screenshotDir, { recursive: true });
      await page.screenshot({
        path: path.join(screenshotDir, "expo-desktop-topics.png"),
        fullPage: true,
      });
      await page.locator('[data-category="physics"]').click();
      await page.screenshot({
        path: path.join(screenshotDir, "expo-desktop-question.png"),
        fullPage: true,
      });
      await page.keyboard.press("1");
      await page.screenshot({
        path: path.join(screenshotDir, "expo-desktop-result.png"),
        fullPage: true,
      });
      await page.locator("#expoTheme").click();
      await page.screenshot({
        path: path.join(screenshotDir, "expo-desktop-result-light.png"),
        fullPage: true,
      });
    }
    const computers = await Promise.all([browser.newContext(), browser.newContext()]);
    const originalRound = await page.locator("#expoQuestion").getAttribute("data-question-id");
    for (const computer of computers) {
      const other = await computer.newPage();
      await other.goto(`${base}/pages/expo.html`);
      await other.locator("[data-category]").first().waitFor();
      assert.equal(await other.locator("#expoScore").textContent(), "0");
      assert.equal(
        await other.locator("#expoTopics").isVisible(),
        true,
        "Other computer does not inherit the active round"
      );
      await other.locator('[data-category="sports"]').click();
      const otherQuestionId = await other.locator("#expoQuestion").getAttribute("data-question-id");
      assert.equal(bank.questions.find((item) => item.id === otherQuestionId).category, "sports");
      assert.equal(
        await page.locator("#expoQuestion").getAttribute("data-question-id"),
        originalRound
      );
    }
    const switching = await browser.newPage();
    await switching.addInitScript(() => {
      Math.random = () => 0.999999;
    });
    await switching.goto(`${base}/pages/expo.html`);
    await switching.locator("[data-category]").first().waitFor();
    let previousId = "";
    for (const mode of ["all", "logic", "all", "logic"]) {
      await switching.locator(mode === "all" ? "#expoRandom" : '[data-category="logic"]').click();
      const id = await switching.locator("#expoQuestion").getAttribute("data-question-id");
      assert.notEqual(
        id,
        previousId,
        "Changing between random and category must not repeat the last question"
      );
      previousId = id;
      await switching.keyboard.press("Escape");
    }
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(`${base}/pages/expo.html`);
    await mobile.locator("[data-category]").first().waitFor();
    assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (screenshotDir)
      await mobile.screenshot({
        path: path.join(screenshotDir, "expo-mobile-topics.png"),
        fullPage: true,
      });
    await mobile.locator('[data-category="fashion"]').click();
    assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await mobile.locator("#expoChangeTopic").click();
    assert.equal(await mobile.locator("#expoNextPerson").isVisible(), true);
    const broken = await browser.newPage();
    await broken.route("**/assets/expo/questions.json*", (route) =>
      route.fulfill({ status: 503, body: "unavailable" })
    );
    await broken.goto(`${base}/pages/expo.html`);
    await broken.locator("#expoRetry").waitFor();
    assert.equal(await broken.locator("#expoRandom").isEnabled(), false);
    await broken.unroute("**/assets/expo/questions.json*");
    await broken.locator("#expoRetry").click();
    await broken.locator("[data-category]").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Expo: 120 questions, emoji, category decks, answer feedback, participant scores, keyboard, reset timers, three isolated computers, mobile layout and loading retry passed."
    );
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
