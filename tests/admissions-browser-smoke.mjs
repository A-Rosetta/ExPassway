import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { ADMISSIONS_DESTINATIONS } from "../cloudflare/admissions-destinations.js";

const origin = "https://admissions.test";
const entry = `${origin}/pages/admissions.html`;
const root = new URL("../", import.meta.url);
const browser = await chromium.launch();
const screenshots = process.env.ADMISSIONS_SCREENSHOTS;
const requests = [];
const problems = [];
const unexpected = [];
const year = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Singapore", year: "numeric" }).format(new Date())) + 2;
let status = 200;
const fakePlan = {
  summary: "Prepare your engineering application around your AS grades and test schedule.",
  actions: [
    { title: "This term", description: "Check required mathematics subjects on each university course page." },
    { title: "Summer break", description: "Complete the planned robotics prototype and record your role." },
    { title: "Before submitting", description: "Prepare your school records and confirm submission arrangements." },
  ],
  checks: ["Confirm application deadlines with each programme.", "Check language test requirements."],
};

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, locale: "en-US" });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.fulfill({ status: 200, body: "" });
    if (url.pathname === "/api/admissions/destinations") {
      return route.fulfill({ json: { ok: true, data: { destinations: ADMISSIONS_DESTINATIONS } } });
    }
    if (url.pathname === "/api/admissions/plan") {
      requests.push({ body: request.postDataJSON(), auth: request.headers().authorization });
      return route.fulfill({ status, json: status === 200
        ? { ok: true, data: { plan: fakePlan } }
        : { ok: false, error: { details: { retryAfterSeconds: 11 } } } });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { ok: true, data: [] } });
    const type = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" }[url.pathname.split(".").at(-1)];
    try {
      return route.fulfill({ contentType: type, body: await readFile(new URL(url.pathname.slice(1), root)) });
    } catch (_error) {
      unexpected.push(url.pathname);
      return route.fulfill({ status: 404 });
    }
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(`${origin}/index.html`);
  await page.getByRole("link", { name: "Admissions planner" }).click();
  await page.waitForURL(entry);
  assert.equal(await page.title(), "Admissions planner · ExPassWay");
  const guides = page.locator("#admissionsGuides details");
  await guides.last().waitFor();
  assert.equal(await guides.count(), 8);
  const uk = page.locator('#admissionsGuides details[data-destination="uk"]');
  await uk.locator("summary").click();
  const officialLink = uk.getByRole("link", { name: "UCAS undergraduate application" });
  assert.match(await officialLink.getAttribute("href"), /^https:\/\/www\.ucas\.com\//);
  assert.equal(await uk.getByRole("heading", { name: "Common materials" }).isVisible(), true);

  const select = (name) => page.getByRole("checkbox", { name, exact: true });
  await select("United Kingdom").check();
  await select("United States").check();
  await select("Canada").check();
  await select("Australia").check();
  assert.equal(await select("Germany").isDisabled(), true);
  await select("Canada").uncheck();
  await select("Australia").uncheck();
  assert.equal(await select("Germany").isDisabled(), false);
  await page.getByLabel("Curriculum stage").selectOption("as-level");
  await page.getByLabel("Current school year").fill("Year 12");
  await page.getByLabel("Intended subject or degree").fill("Engineering");
  await page.getByLabel("Intended entry year").fill(String(year));
  await page.getByLabel("Target application month").fill(`${year - 1}-10`);
  await page.getByLabel("Grades and predicted results").fill("AS Mathematics A");
  await page.getByLabel("Standardized and language tests").fill("IELTS in July");
  await page.getByLabel("Research and projects").fill("Wind tunnel modelling");
  await page.getByLabel("Competitions and awards").fill("Physics Olympiad");
  await page.getByLabel("Winter break activities").fill("Read mechanics papers");
  await page.getByLabel("Summer break activities").fill("Robotics prototype");
  await page.getByLabel("Interests").fill("Sustainable engineering");
  await page.getByLabel("Extracurricular activities").fill("Robotics club");

  const generate = page.getByRole("button", { name: "Generate AI plan" });
  await generate.click();
  assert.equal(await page.getByRole("link", { name: "Sign in" }).getAttribute("href"), "login.html?next=admissions.html");
  assert.equal(requests.length, 0);
  await page.evaluate(() => localStorage.setItem("alevel.authToken", "fixture-token"));
  await generate.click();
  const result = page.getByRole("heading", { name: "Your application plan" });
  await result.waitFor();
  assert.equal(await page.locator("#admissionsMilestones li").count(), 3);
  assert.equal(await page.locator("#admissionsChecks li").count(), 2);
  assert.deepEqual(requests[0], { auth: "Bearer fixture-token", body: {
    destinationIds: ["us", "uk"], stage: "as-level", intakeYear: year, submissionMonth: `${year - 1}-10`, field: "Engineering", language: "en",
    profile: { currentGrade: "Year 12", academicResults: "AS Mathematics A", tests: "IELTS in July", research: "Wind tunnel modelling", winterActivities: "Read mechanics papers", summerActivities: "Robotics prototype", competitions: "Physics Olympiad", interests: "Sustainable engineering", extracurricular: "Robotics club" },
  } });
  if (screenshots) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(screenshots, "admissions-desktop.png") });
    await result.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshots, "admissions-plan.png") });
  }

  status = 429;
  await generate.click();
  await page.getByText("Wait 11 seconds before trying again.").waitFor();
  status = 503;
  await generate.click();
  await page.getByText(/AI planning is temporarily unavailable/).waitFor();
  assert.equal(await officialLink.isVisible(), true);
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  assert.equal(await page.title(), "升学规划 · ExPassWay");
  assert.equal(await select("英国").isChecked(), true);
  assert.equal(await page.getByLabel("目前年级").inputValue(), "Year 12");
  assert.equal(await uk.getAttribute("open"), "");
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes("Wind tunnel")), false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (screenshots) await page.screenshot({ path: join(screenshots, "admissions-mobile.png") });
  await page.getByRole("link", { name: "官方申请指南" }).click();
  assert.equal(new URL(page.url()).hash, "#admissionsGuide");
  assert.deepEqual(problems, []);
  assert.deepEqual(unexpected, []);
  console.log("Admissions browser smoke passed (official guides, bilingual profile, guest access, all form fields, plan, cooldown, and mobile).");
} finally {
  await browser.close();
}
