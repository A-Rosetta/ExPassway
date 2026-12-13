import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { jsPDF } from "jspdf";
import { Miniflare } from "miniflare";
import { chromium } from "playwright";
import { handleByodRequest } from "../cloudflare/byod-api.js";
import { buildByodAssets } from "../tools/build-byod-assets.mjs";

const AUTH_SECRET = "byod-browser-test-secret-that-will-never-be-used-in-production";
const ROOT = new URL("../", import.meta.url);
const scratch = await mkdtemp(join(tmpdir(), "expassway-byod-test-"));
const mf = new Miniflare({ modules: true, script: "export default { fetch: () => new Response() };", d1Databases: { DB: "byod-browser-test" } });
const mime = { html: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", wasm: "application/wasm" };
let server;
let browser;

function token(userId) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: now, exp: now + 3600 })).toString("base64url");
  return `${payload}.${createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url")}`;
}

function jpegSize(dataUrl) {
  const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
  for (let offset = 2; offset < bytes.length; offset += bytes.readUInt16BE(offset + 2) + 2) {
    if (bytes[offset] === 255 && bytes[offset + 1] === 192) return [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
  }
  throw new Error("Invalid JPEG result from the browser");
}

try {
  await mkdir(join(scratch, "scripts"));
  await copyFile(new URL("scripts/byod.js", ROOT), join(scratch, "scripts/byod.js"));
  await buildByodAssets(scratch);
  const db = await mf.getD1Database("DB");
  await db.prepare("CREATE TABLE users (id TEXT PRIMARY KEY, disabled_at TEXT)").run();
  await db.prepare("INSERT INTO users VALUES ('learner', NULL), ('other', NULL)").run();
  await db.prepare("CREATE TABLE ai_call_cooldowns (user_id TEXT PRIMARY KEY, reservation_id TEXT, called_at INTEGER)").run();
  const providerRequests = [];
  const env = { DB: db, AUTH_SECRET, BYOD_ENABLED: "true", BYOD_PROCESSOR_APPROVED: "true", BYOD_INVITED_USER_IDS: "learner",
    BYOD_PROVIDER: "workers-ai", BYOD_ACCESS: "invited",
    BYOD_AI: { async run(_model, { messages }) {
      providerRequests.push(jpegSize(messages[1].content[1].image_url.url));
      const fixture = providerRequests.length === 1
        ? { kind: "answer", hint: "Start by multiplying two by three.", steps: ["2 × 3 = 6", "6 + 1 = 7"], answer: "7", message: "" }
        : { kind: "unclear", hint: "", steps: [], answer: "", message: "Include the missing diagram." };
      return { choices: [{ message: { content: JSON.stringify(fixture) } }] };
    } } };
  const csp = (await readFile(new URL("_headers", ROOT), "utf8")).match(/^\s*Content-Security-Policy:\s*(.+)$/m)[1].trim();

  server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, `http://${incoming.headers.host}`);
      if (url.pathname.startsWith("/api/byod/")) {
        const request = new Request(url, { method: incoming.method, headers: incoming.headers,
          ...(incoming.method === "POST" ? { body: Readable.toWeb(incoming), duplex: "half" } : {}) });
        const response = await handleByodRequest(request, env);
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        outgoing.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      const path = url.pathname.slice(1);
      const built = path.startsWith("assets/vendor/byod-pdfjs/");
      if (path.includes("..") || !/^(?:(?:pages|scripts|assets)\/|_headers$)/.test(path)) throw new Error("Not found");
      const bytes = await readFile(built ? join(scratch, path) : new URL(path, ROOT));
      outgoing.writeHead(200, { "Content-Security-Policy": csp, "X-Content-Type-Options": "nosniff",
        "Content-Type": mime[path.split(".").pop()] || "application/octet-stream" });
      outgoing.end(bytes);
    } catch (_error) { outgoing.writeHead(404).end(); }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/pages/byod.html`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  let assistRequests = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (request.url().endsWith("/api/byod/assist")) assistRequests += 1; });
  await page.goto(url);
  await page.getByRole("link", { name: "Sign in" }).waitFor();
  assert.equal(await page.locator("#byodForm").isVisible(), false);

  const session = await context.newPage();
  await session.goto(url);
  await session.evaluate((value) => localStorage.setItem("alevel.authToken", value), token("learner"));
  await page.locator("#byodForm").waitFor();
  await page.getByText(/Cloudflare Workers AI processes the selected image/).waitFor();
  const blockedFixture = new jsPDF();
  blockedFixture.text("Cambridge Assessment International Education - fake question paper", 20, 20);
  await page.locator("#byodFile").setInputFiles({ name: "synthetic-identifier-test.pdf", mimeType: "application/pdf", buffer: Buffer.from(blockedFixture.output("arraybuffer")) });
  await page.getByText(/The local check found Cambridge exam material/).waitFor();
  assert.equal(await page.locator("#byodCanvas").isVisible(), false);
  assert.equal(await page.locator("#byodSubmit").isDisabled(), true);
  assert.equal(providerRequests.length, 0, "Recognisable Cambridge text is blocked before transmission.");

  const pdf = new jsPDF();
  pdf.text("Page one - study exercises", 20, 20);
  pdf.addPage().text("Page two - what is two times three plus one?", 20, 20);
  await page.locator("#byodFile").setInputFiles({ name: "original-study.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.output("arraybuffer")) });
  await page.locator("#byodPage").waitFor();
  assert.equal(await page.locator("#byodPage option").count(), 2);
  const firstPage = await page.locator("#byodCanvas").evaluate((canvas) => canvas.toDataURL());
  await page.locator("#byodPage").selectOption("2");
  await page.locator("#byodCanvas").waitFor();
  assert.notEqual(await page.locator("#byodCanvas").evaluate((canvas) => canvas.toDataURL()), firstPage);
  const nonWhitePixels = await page.locator("#byodCanvas").evaluate((canvas) => {
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, Math.min(canvas.height, 200)).data;
    return pixels.some((value, index) => index % 4 !== 3 && value < 100);
  });
  assert.equal(nonWhitePixels, true, "The selected PDF page is rendered locally.");
  assert.equal(providerRequests.length, 0, "Opening and rendering a PDF sends no document.");
  await page.locator("summary").filter({ hasText: "Adjust the crop" }).click();
  await page.locator("#byodRight").fill("75");
  await page.locator("#byodBottom").fill("20");
  await page.locator("#byodApplyCrop").click();
  await page.locator("#byodRights").selectOption("own-work");
  await page.locator("#byodSubmit").click();
  await page.locator("#byodHint").waitFor();
  assert.equal(await page.locator("#byodAnswer").isVisible(), false);
  await page.getByText("Show the steps", { exact: true }).click();
  assert.equal(await page.locator("#byodSteps li").count(), 2);
  await page.getByText("Show the AI reference answer", { exact: true }).click();
  assert.equal(await page.locator("#byodAnswer").textContent(), "7");
  const [width, height] = providerRequests[0];
  assert(width < 1300 && height < 500, "Only the selected subset reached the provider.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#byodClear").click();
  assert.equal(await page.locator("#byodResult").isVisible(), false);
  assert.equal(await page.locator("#byodCanvas").isVisible(), false);
  assert.equal(await page.locator("#byodFile").inputValue(), "");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 200, 100);
    ctx.fillStyle = "black";
    ctx.fillText("What is the length?", 20, 30);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await db.prepare("UPDATE ai_call_cooldowns SET called_at = 0 WHERE user_id = 'learner'").run();
  await page.locator("#byodFile").setInputFiles({ name: "original-image.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.locator("#byodCanvas").waitFor();
  const preview = page.locator("#byodCanvas");
  await page.bringToFront();
  await preview.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
  const rect = await preview.boundingBox();
  const start = { x: rect.x + rect.width * .15, y: rect.y + rect.height * .15 };
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, start);
  assert.equal(hit, "byodCanvas", `Crop start must be in the canvas at ${JSON.stringify(start)}.`);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * .75, rect.y + rect.height * .6);
  await page.mouse.up();
  await page.locator("#byodCropBox").waitFor({ timeout: 3000 });
  await page.locator("#byodRights").selectOption("ai-permission");
  await page.route("**/api/byod/assist", (route) => route.fulfill({
    status: 503, json: { ok: false, error: { code: "BYOD_PROVIDER_UNAVAILABLE" } },
  }), { times: 1 });
  await page.locator("#byodSubmit").click();
  await page.getByText(/The AI study service is temporarily unavailable/).waitFor();
  assert.equal(await page.locator("#byodCropBox").isVisible(), true);
  assert.equal(await page.locator("#byodRights").inputValue(), "ai-permission");
  assert.equal(await page.locator("#byodSubmit").isEnabled(), true);
  await page.locator("#byodSubmit").click();
  await page.getByText("Include the missing diagram.").waitFor();
  assert(providerRequests[1][0] < 150 && providerRequests[1][1] < 75, "Dragging sets the region sent by the mobile layout.");

  const jpeg = await page.locator("#byodCanvas").evaluate((canvas) => canvas.toDataURL("image/jpeg").split(",")[1]);
  await page.locator("#byodFile").setInputFiles({ name: "original-image.jpeg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") });
  await page.locator("#byodCanvas").waitFor();
  assert.equal(providerRequests.length, 2, "Local JPEG previews also send no document.");
  await session.evaluate((value) => localStorage.setItem("alevel.authToken", value), token("other"));
  await page.getByText(/AI assistance is not enabled for your account/).waitFor();
  assert.equal(await page.locator("#byodProcessor").isVisible(), false);
  assert.equal(await page.locator("#byodForm").isVisible(), true);
  assert.equal(await page.locator("#byodFile").inputValue(), "");
  assert.equal(await page.locator("#byodCanvas").isVisible(), false);
  assert.equal(await page.locator("#byodResult").isVisible(), false);
  assert.equal(await page.locator("#byodSubmit").isVisible(), false);
  await page.locator("#byodFile").setInputFiles({ name: "local-only.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.output("arraybuffer")) });
  await page.locator("#byodCanvas").waitFor();
  await page.locator("#byodFull").click();
  await page.locator("#byodCropBox").waitFor();
  await page.locator("#byodForm").evaluate((form) => form.requestSubmit());
  assert.equal(assistRequests, 3, "Preview-only submission does not call the Worker.");
  assert.equal(providerRequests.length, 2, "Preview-only mode never transmits the document.");
  assert.deepEqual(errors, []);
  console.log("BYOD Chromium desktop/mobile local PDF rendering and restricted-text checks, cropped transmission, progressive help, PNG/JPEG, unclear feedback, and account cleanup passed.");
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mf.dispose();
  await rm(scratch, { recursive: true, force: true });
}
